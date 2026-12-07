package org.ticketbox.ticketing.order.application;

import org.ticketbox.ticketing.application.port.FallbackTicketNames;

import static org.ticketbox.ticketing.order.application.port.OrderEventRepository.Transition.OrderCancelled;
import static org.ticketbox.ticketing.order.application.port.OrderEventRepository.Transition.OrderExpired;
import static org.ticketbox.ticketing.order.application.port.OrderEventRepository.Transition.OrderPaid;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.DuplicateIdempotencyKeyException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.application.port.catalog.ConcertOrderPort;
import org.ticketbox.ticketing.application.port.catalog.ConcertView;
import org.ticketbox.ticketing.application.port.catalog.TicketTypeView;
import org.ticketbox.ticketing.inventory.hold.application.port.PurchaseLock;
import org.ticketbox.ticketing.issuance.application.port.TicketRepository;
import org.ticketbox.ticketing.issuance.application.port.TicketSigner;
import org.ticketbox.ticketing.issuance.domain.Ticket;
import org.ticketbox.ticketing.order.application.dto.CreateOrderRequest;
import org.ticketbox.ticketing.order.application.dto.OrderItemRequest;
import org.ticketbox.ticketing.order.application.dto.OrderItemResponse;
import org.ticketbox.ticketing.order.application.dto.OrderResponse;
import org.ticketbox.ticketing.order.application.mapper.OrderMapper;
import org.ticketbox.ticketing.order.application.port.OrderEventRepository;
import org.ticketbox.ticketing.order.application.port.OrderIdempotency;
import org.ticketbox.ticketing.order.application.port.OrderItemRepository;
import org.ticketbox.ticketing.order.application.port.OrderRepository;
import org.ticketbox.ticketing.order.application.port.PurchaseSessions;
import org.ticketbox.ticketing.order.domain.Order;
import org.ticketbox.ticketing.order.domain.OrderItem;
import org.ticketbox.ticketing.queue.application.port.QueueAccessPort;

import org.ticketbox.ticketing.order.domain.Money;
import org.ticketbox.ticketing.performance.application.PerformanceHolds;
import org.ticketbox.ticketing.performance.application.port.PerformanceStock;
import org.ticketbox.ticketing.performance.application.port.PerformanceStock.Allocation;
import org.ticketbox.ticketing.performance.application.port.PerformanceStock.Scope;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class OrderService {

    private final FallbackTicketNames fallbackNames;
    private final PurchaseLock purchaseGuard;
    private final OrderEventRepository orderEvents;
    private final ConcertOrderPort concertOrderPort;
    private final org.ticketbox.ticketing.performance.application.port.PerformanceCatalog performanceCatalog;
    private final org.ticketbox.ticketing.inventory.application.port.InventoryPort inventory;
    private final PerformanceHolds performanceHolds;
    private final PerformanceStock performanceStock;
    private final org.ticketbox.ticketing.settings.application.BusinessSettings businessSettings;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderMapper orderMapper;
    private final TicketSigner ticketSigner;
    private final PurchaseSessions purchaseSessions;
    private final TicketRepository ticketRepository;
    private final OrderIdempotency idempotencyService;
    private final QueueAccessPort queueAccessPort;
    private final org.ticketbox.ticketing.inventory.hold.application.port.TicketHoldRepository
            ticketHoldRepository;
    private final org.ticketbox.ticketing.reporting.application.port.SalesLedger salesLedger;

    private static final List<Order.Status> ACTIVE_STATUSES =
            List.of(Order.Status.AWAITING_PAYMENT, Order.Status.PAID);
    private static final int EXPIRED_ORDER_BATCH_SIZE = 100;

    @Transactional
    public OrderResponse createOrder(
            CreateOrderRequest request,
            UUID userId,
            String idempotencyKey,
            String queueAccessToken) {
        OrderIdempotency.IdempotencyClaim claim =
                idempotencyService.claimOrder(userId, idempotencyKey);

        try {
            orderRepository
                    .findByUserIdAndIdempotencyKey(userId, claim.clientKey())
                    .ifPresent(
                            existing -> {
                                throw new DuplicateIdempotencyKeyException(claim.clientKey());
                            });

            return createOrderInsideClaim(request, userId, claim, queueAccessToken);
        } catch (RuntimeException ex) {
            idempotencyService.release(claim);
            throw ex;
        }
    }

    @Transactional
    public OrderResponse createPerformanceOrder(UUID performanceId, UUID userId, long holdVersion,
                                                String idempotencyKey, String queueAccessToken) {
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.trim().length() > 128) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.idempotency-key.invalid");
        }
        String key = idempotencyKey.trim();
        var existing = orderRepository.findByUserIdAndIdempotencyKey(userId, key);
        if (existing.isPresent()) return recoverPerformanceOrder(existing.get(), performanceId, holdVersion, key);

        OrderIdempotency.IdempotencyClaim claim;
        try {
            claim = idempotencyService.claimOrder(userId, key);
        } catch (DuplicateIdempotencyKeyException duplicate) {
            return orderRepository.findByUserIdAndIdempotencyKey(userId, key)
                    .map(order -> recoverPerformanceOrder(order, performanceId, holdVersion, key))
                    .orElseThrow(() -> duplicate);
        }
        try {
            existing = orderRepository.findByUserIdAndIdempotencyKey(userId, key);
            if (existing.isPresent()) {
                idempotencyService.completeAfterCommit(claim, existing.get().getId());
                return recoverPerformanceOrder(existing.get(), performanceId, holdVersion, key);
            }
            return createPerformanceOrderInsideClaim(
                    new Scope(performanceId, userId), holdVersion, queueAccessToken, claim);
        } catch (RuntimeException failure) {
            idempotencyService.release(claim);
            throw failure;
        }
    }

    private OrderResponse recoverPerformanceOrder(Order order, UUID performanceId, long holdVersion, String key) {
        if (!performanceId.equals(order.getPerformanceId()) || !Objects.equals(order.getPerformanceHoldVersion(), holdVersion)) {
            throw new DuplicateIdempotencyKeyException(key);
        }
        return toOrderResponse(order);
    }

    private OrderResponse createPerformanceOrderInsideClaim(
            Scope scope, long holdVersion, String token, OrderIdempotency.IdempotencyClaim claim) {
        var checkout = performanceHolds.lockForCheckout(scope, token, holdVersion);
        var sale = checkout.sale();
        var lines = checkout.hold().items().stream()
                .map(line -> OrderItem.pricedPerformance(line.offerId(), line.groupId(), line.seatId(),
                        line.quantity(), line.unitPrice(), line.offerName(), line.sectionLabel(),
                        line.rowLabel(), line.seatLabel())).toList();
        var total = lines.stream().map(OrderItem::getSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (total.compareTo(BigDecimal.valueOf(999_999_999_999L)) > 0) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.performance.total-too-large");
        }
        var order = Order.awaitingPayment(scope.userId(), scope.performanceId(), new Money(total),
                claim.clientKey(), checkout.now().plus(businessSettings.unpaidOrderExpiry()));
        order.snapshotPerformance(sale.eventId(), sale.title(), sale.venueName(), sale.startsAt(), holdVersion);
        order.assignReferenceCode(orderRepository.nextReferenceCode());
        var saved = orderRepository.save(order);
        saved.addItems(lines);
        orderRepository.save(saved);
        orderEvents.created(saved.getId());

        var persistedLines = orderItemRepository.findByOrderId(saved.getId());
        var itemIdsBySeat = persistedLines.stream().filter(item -> item.getSeatId() != null)
                .collect(Collectors.toMap(OrderItem::getSeatId, OrderItem::getId));
        var allocations = checkout.hold().items().stream()
                .map(line -> new Allocation(line, line.seatId() == null ? null
                        : java.util.Objects.requireNonNull(itemIdsBySeat.get(line.seatId()))))
                .toList();
        performanceHolds.allocate(scope, checkout.hold(), allocations);
        idempotencyService.completeAfterCommit(claim, saved.getId());
        releaseQueueSlotAfterCommit(scope.performanceId(), scope.userId(), token);
        return orderMapper.toResponse(saved, persistedLines.stream()
                .map(line -> orderMapper.toItemResponse(line, line.getOfferName())).toList(), sale.title());
    }

    private OrderResponse createOrderInsideClaim(
            CreateOrderRequest request,
            UUID userId,
            OrderIdempotency.IdempotencyClaim claim,
            String queueAccessToken) {
        String lockKey = "lock:user:" + userId;
        String lockToken = UUID.randomUUID().toString();
        Boolean acquired = purchaseSessions.acquire(lockKey, lockToken);
        if (Boolean.FALSE.equals(acquired)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.order.request-in-progress");
        }

        releaseUserLockAfterTransaction(lockKey, lockToken);

        if (performanceCatalog.usesPerformanceStock(request.concertId())
                || concertOrderPort.lockAndCheckSalesSuspended(request.concertId())) {
            throw new AppException(ErrorCode.CONCERT_NOT_ON_SALE, "error.concert-not-on-sale");
        }
        ConcertView concert =
                concertOrderPort
                        .findConcertById(request.concertId())
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.CONCERT_NOT_FOUND,
                                                "error.concert-not-found"));

        if (!"ON_SALE".equals(concert.status())) {
            throw new AppException(ErrorCode.CONCERT_NOT_ON_SALE, "error.concert-not-on-sale");
        }

        OffsetDateTime now = OffsetDateTime.now();
        if (concert.saleStartAt().isAfter(now)
                || (concert.saleEndAt() != null && concert.saleEndAt().isBefore(now))) {
            throw new AppException(
                    ErrorCode.SALE_NOT_OPEN,
                    "error.order.sale-not-open-for-concert",
                    concert.title());
        }

        purchaseGuard.lock(userId, request.concertId());
        queueAccessPort.validateAccess(request.concertId(), userId, queueAccessToken);
        if (request.items().stream().map(OrderItemRequest::ticketTypeId).distinct().count()
                != request.items().size()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.order.duplicate-ticket-type");
        }

        List<UUID> ticketTypeIds =
                request.items().stream().map(OrderItemRequest::ticketTypeId).toList();

        List<TicketTypeView> ticketTypes = concertOrderPort.findTicketTypesByIds(ticketTypeIds);
        Map<UUID, TicketTypeView> typeMap =
                ticketTypes.stream().collect(Collectors.toMap(TicketTypeView::id, t -> t));

        List<org.ticketbox.ticketing.inventory.hold.domain.TicketHold> userHolds =
                ticketHoldRepository.findByUserIdAndConcertId(userId, request.concertId());
        userHolds =
                userHolds.stream()
                        .sorted(
                                Comparator.comparing(
                                        org.ticketbox.ticketing.inventory.hold.domain.TicketHold
                                                ::getTicketTypeId))
                        .toList();
        // Combine every stock change before locking inventory rows, including omitted/stale holds.
        // A single UUID order prevents cross-account A->B / B->A deadlocks.
        Map<UUID, Integer> inventoryDeltas = new TreeMap<>();
        for (var hold : userHolds) {
            if (!hold.getExpiresAt().isAfter(now)
                    || !queueAccessToken.equals(hold.getSessionToken())
                    || !ticketTypeIds.contains(hold.getTicketTypeId())) {
                inventoryDeltas.merge(hold.getTicketTypeId(), hold.getQuantity(), Integer::sum);
            }
        }
        Map<UUID, Integer> holdMap =
                userHolds.stream()
                        .filter(
                                hold ->
                                        hold.getExpiresAt().isAfter(now)
                                                && queueAccessToken.equals(hold.getSessionToken())
                                                && ticketTypeIds.contains(hold.getTicketTypeId()))
                        .collect(
                                Collectors.toMap(
                                        org.ticketbox.ticketing.inventory.hold.domain.TicketHold
                                                ::getTicketTypeId,
                                        org.ticketbox.ticketing.inventory.hold.domain.TicketHold
                                                ::getQuantity));

        BigDecimal totalAmount = BigDecimal.ZERO;
        List<OrderItem> orderItems = new ArrayList<>();

        for (OrderItemRequest itemRequest :
                request.items().stream()
                        .sorted(Comparator.comparing(OrderItemRequest::ticketTypeId))
                        .toList()) {
            TicketTypeView type = typeMap.get(itemRequest.ticketTypeId());

            if (type == null) {
                throw new AppException(
                        ErrorCode.TICKET_TYPE_NOT_IN_CONCERT,
                        "error.ticket-type.not-found-by-id",
                        itemRequest.ticketTypeId());
            }

            if (!request.concertId().equals(type.concertId())) {
                throw new AppException(
                        ErrorCode.TICKET_TYPE_NOT_IN_CONCERT, "error.ticket-type-not-in-concert");
            }

            if (!type.isActive()) {
                throw new AppException(
                        ErrorCode.TICKET_TYPE_NOT_IN_CONCERT, "error.ticket-type.inactive");
            }

            int alreadyOrdered =
                    orderItemRepository.sumQuantityByUserIdAndTicketTypeId(
                            userId, type.id(), ACTIVE_STATUSES);

            int heldQty = holdMap.getOrDefault(type.id(), 0);

            if (alreadyOrdered + itemRequest.quantity() > type.maxPerAccount()) {
                throw new AppException(
                        ErrorCode.TICKET_LIMIT_EXCEEDED,
                        "error.order.section-purchase-limit",
                        type.name(),
                        type.maxPerAccount());
            }

            if (itemRequest.quantity() < 1)
                throw new AppException(ErrorCode.INVALID_REQUEST, "error.quantity.positive");
            inventoryDeltas.merge(type.id(), heldQty - itemRequest.quantity(), Integer::sum);

            BigDecimal unitPrice = type.price();
            BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(itemRequest.quantity()));
            totalAmount = totalAmount.add(subtotal);

            OrderItem orderItem = OrderItem.priced(type.id(), itemRequest.quantity(), unitPrice);
            orderItems.add(orderItem);
        }

        for (var delta : inventoryDeltas.entrySet()) {
            if (delta.getValue() > 0) inventory.release(delta.getKey(), delta.getValue());
            else if (delta.getValue() < 0
                    && !inventory.reserve(delta.getKey(), -delta.getValue())) {
                throw new AppException(
                        ErrorCode.TICKET_SOLD_OUT,
                        "error.order.ticket-type-sold-out",
                        delta.getKey());
            }
        }
        ticketHoldRepository.deleteByUserIdAndConcertId(userId, request.concertId());

        Order order =
                Order.awaitingPayment(
                        userId,
                        request.concertId(),
                        new org.ticketbox.ticketing.order.domain.Money(totalAmount),
                        claim.clientKey(),
                        now.plus(businessSettings.unpaidOrderExpiry()));

        order.assignReferenceCode(orderRepository.nextReferenceCode());
        Order savedOrder = orderRepository.save(order);

        savedOrder.addItems(orderItems);
        orderRepository.save(savedOrder);
        orderEvents.created(savedOrder.getId());

        List<OrderItemResponse> itemResponses =
                orderItems.stream()
                        .map(
                                item -> {
                                    String typeName = typeMap.get(item.getTicketTypeId()).name();
                                    return orderMapper.toItemResponse(item, typeName);
                                })
                        .toList();

        OrderResponse response = orderMapper.toResponse(savedOrder, itemResponses, concert.title());

        idempotencyService.completeAfterCommit(claim, savedOrder.getId());
        releaseQueueSlotAfterCommit(request.concertId(), userId, queueAccessToken);
        return response;
    }

    private void releaseQueueSlotAfterCommit(UUID concertId, UUID userId, String token) {
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        try {
                            queueAccessPort.finishShoppingSession(concertId, userId, token);
                        } catch (RuntimeException exception) {
                            log.warn(
                                    "Committed order retained; shopping lease will expire",
                                    exception);
                        }
                    }
                });
    }

    private void releaseUserLockAfterTransaction(String lockKey, String lockToken) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            purchaseSessions.release(lockKey, lockToken);
            throw new IllegalStateException("User purchase lock requires an active transaction");
        }

        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        try {
                            purchaseSessions.release(lockKey, lockToken);
                        } catch (RuntimeException exception) {
                            log.warn("Purchase cache lock will expire");
                        }
                    }
                });
    }

    @org.ticketbox.ticketing.application.query.ReplicaRead
    public List<OrderResponse> listUserOrders(UUID userId) {
        List<Order> orders = orderRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (orders.isEmpty()) {
            return Collections.emptyList();
        }

        List<UUID> orderIds = orders.stream().map(Order::getId).toList();
        List<OrderItem> allItems = orderItemRepository.findByOrderIdIn(orderIds);
        Map<UUID, List<OrderItem>> itemsByOrderId =
                allItems.stream().collect(Collectors.groupingBy(OrderItem::getOrderId));

        Set<UUID> concertIds = orders.stream().map(Order::getConcertId).collect(Collectors.toSet());
        List<ConcertView> concerts = concertOrderPort.findConcertsByIds(concertIds);
        Map<UUID, String> concertTitles =
                concerts.stream().collect(Collectors.toMap(ConcertView::id, ConcertView::title));

        Set<UUID> ticketTypeIds =
                allItems.stream().map(OrderItem::getTicketTypeId).collect(Collectors.toSet());
        List<TicketTypeView> ticketTypes = concertOrderPort.findTicketTypesByIds(ticketTypeIds);
        Map<UUID, String> ticketTypeNames =
                ticketTypes.stream()
                        .collect(Collectors.toMap(TicketTypeView::id, TicketTypeView::name));

        return orders.stream()
                .map(
                        order -> {
                            List<OrderItem> orderItems =
                                    itemsByOrderId.getOrDefault(
                                            order.getId(), Collections.emptyList());
                            List<OrderItemResponse> itemResponses =
                                    orderItems.stream()
                                            .map(
                                                    item -> {
                                                        String typeName =
                                                                ticketTypeNames.getOrDefault(
                                                                        item.getTicketTypeId(),
                                                                        fallbackNames
                                                                                .unknownTicketType());
                                                        return orderMapper.toItemResponse(
                                                                item, typeName);
                                                    })
                                            .toList();

                            String concertTitle =
                                    concertTitles.getOrDefault(
                                            order.getConcertId(), fallbackNames.unknownConcert());
                            return orderMapper.toResponse(order, itemResponses, concertTitle);
                        })
                .toList();
    }

    public OrderResponse getOrderByIdempotencyKey(String key, UUID userId) {
        if (key == null || key.isBlank() || key.trim().length() > 128) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.idempotency-key.invalid");
        }
        Order order =
                orderRepository
                        .findByUserIdAndIdempotencyKey(userId, key.trim())
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));
        return getOrderDetail(order.getId(), userId);
    }

    public OrderResponse getOrderDetail(UUID id, UUID userId) {
        Order order =
                orderRepository
                        .findByIdAndUserId(id, userId)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));

        return toOrderResponse(order);
    }

    // ---- Admin / Organizer ----

    /**
     * Admin list: a null {@code organizationId} covers every organization; the organizer endpoints pass theirs so only
     * orders of its concerts match. Newest first, at most {@link #ADMIN_LIST_LIMIT} orders, with payment time, provider and buyer. */
    public List<OrderResponse> listAdminOrders(UUID organizationId, UUID concertId, String status, UUID buyerId,
            String provider, OffsetDateTime from, OffsetDateTime to, String referencePrefix) {
        return searchAdminOrders(organizationId, concertId, status, buyerId, provider, from, to, referencePrefix, ADMIN_LIST_LIMIT);
    }

    /**
     * The newest {@link #ADMIN_EXPORT_LIMIT} orders matching the admin filters, and whether more matched. Fetches one
     * extra row to detect truncation.
     */
    public AdminOrderExport exportAdminOrders(UUID organizationId, UUID concertId, String status, UUID buyerId,
            String provider, OffsetDateTime from, OffsetDateTime to, String referencePrefix) {
        List<OrderResponse> found = searchAdminOrders(organizationId, concertId, status, buyerId, provider, from, to, referencePrefix,
                ADMIN_EXPORT_LIMIT + 1);
        boolean truncated = found.size() > ADMIN_EXPORT_LIMIT;
        return new AdminOrderExport(truncated ? found.subList(0, ADMIN_EXPORT_LIMIT) : found, truncated);
    }

    public record AdminOrderExport(List<OrderResponse> orders, boolean truncated) {}

    static final int ADMIN_EXPORT_LIMIT = 10_000;

    private String adminReferencePrefix(String referencePrefix) {
        String prefix = referencePrefix == null || referencePrefix.isBlank() ? null
                : referencePrefix.strip().toUpperCase(java.util.Locale.ROOT)
                        .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        if (prefix != null && prefix.length() > 40) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        return prefix;
    }

    private List<OrderResponse> searchAdminOrders(UUID organizationId, UUID concertId, String status, UUID buyerId,
            String provider, OffsetDateTime from, OffsetDateTime to, String referencePrefix, int limit) {
        String normalizedStatus = adminFilter(Order.Status.class, status);
        String normalizedProvider = adminFilter(Order.PaymentProvider.class, provider);
        String prefix = adminReferencePrefix(referencePrefix);
        List<Order> orders = orderRepository.searchAdmin(organizationId, concertId, normalizedStatus, buyerId, normalizedProvider,
                from, to, prefix, limit);
        return withAdminFacts(orders, toOrderResponses(orders));
    }

    /** One page of the admin list (newest first) with the same filters; {@code size} is capped at 100. */
    public AdminOrderPage listAdminOrdersPage(UUID organizationId, UUID concertId, String status, UUID buyerId,
            String provider, OffsetDateTime from, OffsetDateTime to, String referencePrefix, int page, int size) {
        if (page < 0 || size < 1) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        String normalizedStatus = adminFilter(Order.Status.class, status);
        String normalizedProvider = adminFilter(Order.PaymentProvider.class, provider);
        String prefix = adminReferencePrefix(referencePrefix);
        int pageSize = Math.min(size, ADMIN_PAGE_MAX_SIZE);
        org.springframework.data.domain.Page<Order> found = orderRepository.searchAdminPage(organizationId,
                concertId, normalizedStatus, buyerId, normalizedProvider, from, to, prefix,
                org.springframework.data.domain.PageRequest.of(page, pageSize));
        return new AdminOrderPage(withAdminFacts(found.getContent(), toOrderResponses(found.getContent())),
                page, pageSize, found.getTotalElements(), found.getTotalPages());
    }

    /** A page of admin orders; {@code page} is zero-based. */
    public record AdminOrderPage(List<OrderResponse> content, int page, int size, long totalElements,
            int totalPages) {}

    static final int ADMIN_PAGE_MAX_SIZE = 100;

    /** A blank filter means none; an unknown value is a bad request rather than a server error. */
    private static <E extends Enum<E>> String adminFilter(Class<E> type, String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return Enum.valueOf(type, value.strip().toUpperCase(java.util.Locale.ROOT)).name();
        } catch (IllegalArgumentException unknown) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
    }

    static final int ADMIN_LIST_LIMIT = 500;

    private static List<OrderResponse> withAdminFacts(List<Order> orders, List<OrderResponse> responses) {
        List<OrderResponse> result = new ArrayList<>(responses.size());
        for (int i = 0; i < responses.size(); i++) {
            Order order = orders.get(i);
            result.add(responses.get(i).withAdminFacts(order.getPaidAt(),
                    order.getPaymentProvider() == null ? null : order.getPaymentProvider().name(), order.getUserId()));
        }
        return result;
    }

    public List<OrderResponse> listAllOrders(UUID concertId, String status) {
        List<Order> orders;

        if (concertId != null && status != null) {
            Order.Status orderStatus = Order.Status.valueOf(status);
            orders =
                    orderRepository.findByConcertIdOrderByCreatedAtDesc(concertId).stream()
                            .filter(o -> o.getStatus() == orderStatus)
                            .toList();
        } else if (concertId != null) {
            orders = orderRepository.findByConcertIdOrderByCreatedAtDesc(concertId);
        } else if (status != null) {
            orders = orderRepository.findByStatusOrderByCreatedAtDesc(Order.Status.valueOf(status));
        } else {
            orders = orderRepository.findAllByOrderByCreatedAtDesc();
        }

        return toOrderResponses(orders);
    }

    public List<OrderResponse> listManagedOrders(
            UUID concertId, String status, UUID requesterId, boolean admin) {
        if (admin) {
            return listAllOrders(concertId, status);
        }

        List<Order> orders;
        if (concertId != null) {
            requireOwnedConcert(concertId, requesterId);
            orders = orderRepository.findByConcertIdOrderByCreatedAtDesc(concertId);
            if (status != null) {
                Order.Status orderStatus = Order.Status.valueOf(status);
                orders = orders.stream().filter(order -> order.getStatus() == orderStatus).toList();
            }
        } else {
            List<UUID> ownedConcertIds = concertOrderPort.findConcertIdsOwnedBy(requesterId);
            if (ownedConcertIds.isEmpty()) {
                return Collections.emptyList();
            }
            orders = status == null
                    ? orderRepository.findByConcertIdInOrderByCreatedAtDesc(ownedConcertIds)
                    : orderRepository.findByConcertIdInAndStatusOrderByCreatedAtDesc(
                            ownedConcertIds, Order.Status.valueOf(status));
        }

        return toOrderResponses(orders);
    }

    List<OrderResponse> toOrderResponses(List<Order> orders) {
        if (orders.isEmpty()) return Collections.emptyList();

        List<UUID> orderIds = orders.stream().map(Order::getId).toList();
        List<OrderItem> allItems = orderItemRepository.findByOrderIdIn(orderIds);
        Map<UUID, List<OrderItem>> itemsByOrderId =
                allItems.stream().collect(Collectors.groupingBy(OrderItem::getOrderId));

        Set<UUID> concertIds = orders.stream().map(Order::getConcertId).collect(Collectors.toSet());
        Map<UUID, String> concertTitles =
                concertOrderPort.findConcertsByIds(concertIds).stream()
                        .collect(Collectors.toMap(ConcertView::id, ConcertView::title));

        Set<UUID> ticketTypeIds =
                allItems.stream().map(OrderItem::getTicketTypeId).collect(Collectors.toSet());
        Map<UUID, String> ticketTypeNames =
                concertOrderPort.findTicketTypesByIds(ticketTypeIds).stream()
                        .collect(Collectors.toMap(TicketTypeView::id, TicketTypeView::name));

        return orders.stream()
                .map(
                        order -> {
                            List<OrderItem> items =
                                    itemsByOrderId.getOrDefault(
                                            order.getId(), Collections.emptyList());
                            List<OrderItemResponse> itemResponses =
                                    items.stream()
                                            .map(
                                                    item ->
                                                            orderMapper.toItemResponse(
                                                                    item,
                                                                    ticketTypeNames.getOrDefault(
                                                                            item.getTicketTypeId(),
                                                                            fallbackNames
                                                                                    .unknownTicketType())))
                                            .toList();
                            return orderMapper.toResponse(
                                    order,
                                    itemResponses,
                                    concertTitles.getOrDefault(
                                            order.getConcertId(), fallbackNames.unknownConcert()));
                        })
                .toList();
    }

    public OrderResponse getAdminOrderDetail(UUID orderId) {
        Order order =
                orderRepository
                        .findById(orderId)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));

        return withAdminFacts(List.of(order), List.of(toOrderResponse(order))).get(0);
    }

    public OrderResponse getManagedOrderDetail(UUID orderId, UUID requesterId, boolean admin) {
        Order order =
                orderRepository
                        .findById(orderId)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));
        if (!admin && !concertOrderPort.isConcertOwnedBy(order.getConcertId(), requesterId)) {
            throw new AppException(ErrorCode.ORDER_NOT_FOUND, "error.order-not-found");
        }
        OrderResponse response = toOrderResponse(order);
        if (admin) return response;
        return response.withAdminFacts(order.getPaidAt(),
                order.getPaymentProvider() == null ? null : order.getPaymentProvider().name(), order.getUserId())
                .withoutPaymentUrl();
    }

    private OrderResponse toOrderResponse(Order order) {
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        if (order.getPerformanceId() != null) {
            return orderMapper.toResponse(order, items.stream()
                    .map(item -> orderMapper.toItemResponse(item, item.getOfferName())).toList(),
                    order.getPerformanceTitle());
        }

        ConcertView concert =
                concertOrderPort
                        .findConcertById(order.getConcertId())
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.CONCERT_NOT_FOUND,
                                                "error.concert-not-found"));

        List<UUID> ticketTypeIds = items.stream().map(OrderItem::getTicketTypeId).toList();
        Map<UUID, String> ticketTypeNames =
                concertOrderPort.findTicketTypesByIds(ticketTypeIds).stream()
                        .collect(Collectors.toMap(TicketTypeView::id, TicketTypeView::name));

        List<OrderItemResponse> itemResponses =
                items.stream()
                        .map(
                                item ->
                                        orderMapper.toItemResponse(
                                                item,
                                                ticketTypeNames.getOrDefault(
                                                        item.getTicketTypeId(),
                                                        fallbackNames.unknownTicketType())))
                        .toList();

        return orderMapper.toResponse(order, itemResponses, concert.title());
    }

    private void requireOwnedConcert(UUID concertId, UUID organizerId) {
        if (!concertOrderPort.isConcertOwnedBy(concertId, organizerId)) {
            throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, "error.concert-not-found");
        }
    }

    public OrderResponse retryPayment(UUID orderId, UUID userId) {
        Order order =
                orderRepository
                        .findByIdAndUserId(orderId, userId)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));

        if (order.getStatus() != Order.Status.AWAITING_PAYMENT) {
            throw new AppException(
                    ErrorCode.INVALID_STATUS_TRANSITION,
                    "error.order.retry-requires-pending",
                    order.getStatus());
        }

        if (order.getExpiresAt().isBefore(OffsetDateTime.now())) {
            throw new AppException(
                    ErrorCode.INVALID_STATUS_TRANSITION, "error.order.payment-deadline-passed");
        }

        return toOrderResponse(order);
    }

    @Transactional
    public OrderResponse cancelOrder(UUID orderId, UUID userId) {
        Order order =
                orderRepository
                        .findByIdForUpdate(orderId)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));
        long version = orderEvents.restore(order);

        if (!order.getUserId().equals(userId)) {
            throw new AppException(ErrorCode.ORDER_NOT_FOUND, "error.order-not-found");
        }

        if (order.getStatus() != Order.Status.AWAITING_PAYMENT) {
            throw new AppException(
                    ErrorCode.INVALID_STATUS_TRANSITION,
                    "error.order.cancellation-requires-pending",
                    order.getStatus());
        }

        purchaseGuard.lock(order.getUserId(), order.getConcertId());
        List<OrderItem> items =
                orderItemRepository.findByOrderId(orderId).stream()
                        .sorted(Comparator.comparing(OrderItem::getTicketTypeId))
                        .toList();
        releasePendingAllocations(order, items);

        order.cancel();
        orderEvents.record(order, version, OrderCancelled);
        orderRepository.save(order);
        log.info(
                "Order {} cancelled by user {}, released {} item type(s) back to inventory",
                orderId,
                userId,
                items.size());

        Set<UUID> ticketTypeIds =
                items.stream().map(OrderItem::getTicketTypeId).collect(Collectors.toSet());
        List<TicketTypeView> ticketTypes = concertOrderPort.findTicketTypesByIds(ticketTypeIds);
        Map<UUID, String> ticketTypeNames =
                ticketTypes.stream()
                        .collect(Collectors.toMap(TicketTypeView::id, TicketTypeView::name));

        ConcertView concert =
                concertOrderPort
                        .findConcertById(order.getConcertId())
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.CONCERT_NOT_FOUND,
                                                "error.concert-not-found"));

        List<OrderItemResponse> itemResponses =
                items.stream()
                        .map(
                                item -> {
                                    String typeName =
                                            ticketTypeNames.getOrDefault(
                                                    item.getTicketTypeId(),
                                                    fallbackNames.unknownTicketType());
                                    return orderMapper.toItemResponse(item, typeName);
                                })
                        .toList();

        return orderMapper.toResponse(order, itemResponses, concert.title());
    }

    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void releasePendingAllocations(Order order, List<OrderItem> items) {
        if (order.getPerformanceId() == null) {
            for (OrderItem item : items.stream().sorted(Comparator.comparing(OrderItem::getTicketTypeId)).toList()) {
                inventory.release(item.getTicketTypeId(), item.getQuantity());
            }
            return;
        }
        // Holds and allocation always write GA pools first, then seats, in UUID order.
        var byResource = Comparator.comparing((OrderItem item) -> item.getSeatId() != null)
                .thenComparing(item -> item.getSeatId() == null ? item.getGroupId() : item.getSeatId());
        for (OrderItem item : items.stream().sorted(byResource).toList()) {
            performanceStock.releaseAllocation(order.getPerformanceId(), item.getGroupId(), item.getSeatId(),
                    item.getQuantity(), item.getId());
        }
    }

    @Transactional
    public boolean expireOrderIfDue(UUID orderId) {
        Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
        if (order == null) return false;
        long version = orderEvents.restore(order);
        if (order.getStatus() != Order.Status.AWAITING_PAYMENT
                || order.getExpiresAt().isAfter(OffsetDateTime.now())) return false;
        purchaseGuard.lock(order.getUserId(), order.getConcertId());
        releasePendingAllocations(order, orderItemRepository.findByOrderId(orderId));
        order.expire(OffsetDateTime.now());
        orderEvents.record(order, version, OrderExpired);
        orderRepository.save(order);
        return true;
    }

    @Transactional
    public boolean handlePaymentSuccess(UUID orderId, String provider, String providerRef) {
        Order order =
                orderRepository
                        .findByIdForUpdate(orderId)
                        .orElseThrow(
                                () ->
                                        new AppException(
                                                ErrorCode.ORDER_NOT_FOUND,
                                                "error.order-not-found"));
        long version = orderEvents.restore(order);

        if (order.getStatus() == Order.Status.PAID) {
            return true;
        }

        if (order.getStatus() != Order.Status.AWAITING_PAYMENT) {
            return false;
        }

        OffsetDateTime decisionTime = OffsetDateTime.now();
        if (!order.getExpiresAt().isAfter(decisionTime)) {
            purchaseGuard.lock(order.getUserId(), order.getConcertId());
            releasePendingAllocations(order, orderItemRepository.findByOrderId(orderId));
            order.expire(OffsetDateTime.now());
            orderEvents.record(order, version, OrderExpired);
            orderRepository.save(order);
            return false;
        }

        order.pay(Order.PaymentProvider.valueOf(provider), providerRef, decisionTime);
        orderEvents.record(order, version, OrderPaid);
        orderRepository.save(order);
        salesLedger.recordSale(orderId, provider, decisionTime);

        List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
        List<Ticket> ticketsToSave = new ArrayList<>();

        for (OrderItem item : items) {
            for (int i = 0; i < item.getQuantity(); i++) {
                Ticket ticket = new Ticket();
                ticket.setOrderItemId(item.getId());
                ticket.setTicketTypeId(item.getTicketTypeId());
                ticket.setConcertId(order.getConcertId());
                ticket.setUserId(order.getUserId());
                ticket.setStatus(Ticket.Status.VALID);

                String qrSecret = UUID.randomUUID().toString();
                ticket.setQrSecret(qrSecret);

                String qrCode =
                        ticketSigner.sign(
                                ticket.getConcertId(),
                                ticket.getTicketTypeId(),
                                ticket.getUserId(),
                                qrSecret);
                ticket.setQrCode(qrCode);

                ticketsToSave.add(ticket);
            }
        }
        ticketRepository.saveAll(ticketsToSave);
        return true;
    }
}
