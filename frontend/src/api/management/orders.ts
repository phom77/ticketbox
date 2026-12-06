import { api, apiCommand, apiGet } from '../client';
import type { Page } from '../concerts';
import type { Order, OrderStatus, PaymentProvider } from '../orders';
import type { Ticket } from '../tickets';
import type { NotificationItem } from '../notifications';
import { managementBase } from './scope';
import type { ManagementApiScope } from './scope';

// ---- Admin Order & Ticket Management ----

export type AdminOrderFilters = {
  concertId?: string;
  status?: OrderStatus;
  /** Admin only. `from` and `to` are inclusive dates; `q` is a reference code prefix. */
  buyerId?: string;
  provider?: PaymentProvider;
  from?: string;
  to?: string;
  q?: string;
};

function orderQuery(params?: AdminOrderFilters) {
  const query = new URLSearchParams();
  for (const key of ['concertId', 'status', 'buyerId', 'provider', 'from', 'to', 'q'] as const) {
    const value = params?.[key];
    if (value) query.set(key, value);
  }
  return query;
}

export function getAdminOrders(
  params?: AdminOrderFilters,
  scope: ManagementApiScope = 'admin',
  signal?: AbortSignal,
) {
  const qs = orderQuery(params).toString();
  return apiGet<Order[]>(`${managementBase(scope)}/orders${qs ? `?${qs}` : ''}`, signal);
}

/** Admin order export: a CSV download of the filtered list, capped at 10,000 rows. */
export type OrderExport = { blob: Blob; filename: string; truncated: boolean };

export function exportAdminOrders(
  params: AdminOrderFilters,
  signal?: AbortSignal,
): Promise<OrderExport> {
  return downloadOrderExport('/api/admin/orders/export', orderQuery(params), signal);
}

async function downloadOrderExport(
  url: string,
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<OrderExport> {
  const query = params.toString();
  const response = await api.get<unknown, { data: Blob; headers: Record<string, unknown> }>(
    `${url}${query ? `?${query}` : ''}`,
    { signal, responseType: 'blob', includeHeaders: true },
  );
  const headers = response.headers ?? {};
  const disposition = String(headers['content-disposition'] ?? '');
  const named = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
  return {
    blob: response.data,
    filename: named ?? `orders-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.csv`,
    truncated: String(headers['x-export-truncated'] ?? '').toLowerCase() === 'true',
  };
}

export type AdminOrderPage = {
  content: Order[];
  /** Zero-based. */
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

/** The admin order list, one page at a time (newest first). */
export function getAdminOrderPage(
  params: AdminOrderFilters,
  page: number,
  size: number,
  signal?: AbortSignal,
) {
  const query = orderQuery(params);
  query.set('page', String(page));
  query.set('size', String(size));
  return apiGet<AdminOrderPage>(`/api/admin/orders?${query}`, signal);
}

/** Organizer order directory filters; the organization comes from the session. Needs FINANCE. */
export type OrganizerOrderFilters = Pick<
  AdminOrderFilters,
  'concertId' | 'status' | 'from' | 'to' | 'q'
>;

function organizerOrderQuery(params: OrganizerOrderFilters) {
  const query = new URLSearchParams();
  for (const key of ['concertId', 'status', 'from', 'to', 'q'] as const) {
    const value = params[key];
    if (value) query.set(key, value);
  }
  return query;
}

/** The organizer order list, one page at a time (newest first); `from` and `to` use the organization's reporting zone. */
export function getOrganizerOrderPage(
  params: OrganizerOrderFilters,
  page: number,
  size: number,
  signal?: AbortSignal,
) {
  const query = organizerOrderQuery(params);
  query.set('page', String(page));
  query.set('size', String(size));
  return apiGet<AdminOrderPage>(`${managementBase('organizer')}/orders?${query}`, signal);
}

/** Organizer order export (FINANCE): a CSV of the filtered list, capped at 10,000 rows. */
export function exportOrganizerOrders(
  params: OrganizerOrderFilters,
  signal?: AbortSignal,
): Promise<OrderExport> {
  return downloadOrderExport(
    `${managementBase('organizer')}/orders/export`,
    organizerOrderQuery(params),
    signal,
  );
}

export type OrderSupportLookup = {
  field: 'referenceCode' | 'orderId' | 'buyerEmail' | 'transactionRef';
  value: string;
};

export type OrderSupportPage = Pick<
  Page<Order>,
  'content' | 'size' | 'totalElements' | 'totalPages'
> & {
  page: number;
};

export function searchAdminOrders(
  lookup: OrderSupportLookup,
  options: { page: number; size: number; concertId?: string },
  scope: ManagementApiScope,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ [lookup.field]: lookup.value });
  if (options.concertId) query.set('concertId', options.concertId);
  query.set('page', String(options.page));
  query.set('size', String(options.size));
  return apiGet<OrderSupportPage>(`${managementBase(scope)}/orders/support?${query}`, signal);
}

export type OrderSupportDetails = {
  tickets: Array<Pick<Ticket, 'id' | 'referenceCode' | 'status' | 'issuedAt'>>;
  payment: {
    attempt: {
      state: string;
      provider: string;
      requestedAmount: number;
      transactionId: string | null;
      verifiedAt: string | null;
    } | null;
    cases: RefundReview[];
  };
  delivery: Array<{ id: string; status: NotificationItem['status']; updatedAt: string }>;
};

export type RefundReview = {
  id: string;
  state: string;
  amount: number;
  externalReference: string | null;
  recordedAt: string | null;
  requestedBy: string | null;
  approvedBy: string | null;
  /** Set when the case was opened from a buyer refund request; absent for operator cases. */
  origin?: 'BUYER' | 'POSTPONEMENT' | null;
  refundRequestId?: string | null;
};

export type RefundDecision = 'REQUEST' | 'APPROVE' | 'CONFIRM' | 'ABORT';

export type RefundCommand = {
  actionId: string;
  caseId?: string;
  action: RefundDecision;
  detail: string;
  amount?: number;
  externalReference?: string;
  occurredAt?: string;
};

export type RefundCase = Omit<RefundReview, 'recordedAt'> & {
  orderId: string;
  provider: string;
  transactionId: string;
  occurredAt: string | null;
  compensation: boolean;
};

export function decideOrderRefund(orderId: string, command: RefundCommand) {
  return apiCommand<RefundCase>(
    'post',
    `/api/admin/orders/${encodeURIComponent(orderId)}/refunds`,
    command,
  );
}

export function getOrderSupportSection<K extends keyof OrderSupportDetails>(
  orderId: string,
  section: K,
  scope: ManagementApiScope,
  signal: AbortSignal,
) {
  return apiGet<OrderSupportDetails[K]>(
    `${managementBase(scope)}/orders/${encodeURIComponent(orderId)}/support/${section}`,
    signal,
  );
}

export function getAdminOrderDetail(
  orderId: string,
  scope: ManagementApiScope = 'admin',
  signal?: AbortSignal,
) {
  return apiGet<Order>(`${managementBase(scope)}/orders/${encodeURIComponent(orderId)}`, signal);
}

/** Admins must give a reason; it is recorded with the change in the order timeline. */
export function updateAdminTicketStatus(
  ticketId: string,
  status: string,
  scope: ManagementApiScope = 'admin',
  reason?: string,
) {
  return apiCommand<Ticket>(
    'patch',
    `${managementBase(scope)}/tickets/${encodeURIComponent(ticketId)}/status`,
    reason ? { status, reason } : { status },
  );
}

/** Sends the order's tickets email again. The reason (required, at most 500 characters) is audited. */
export function resendOrderTickets(orderId: string, reason: string) {
  return apiCommand<{ requestedAt: string }>(
    'post',
    `/api/admin/orders/${encodeURIComponent(orderId)}/ticket-email`,
    { reason },
  );
}

export type OrderTimelineEntry = {
  at: string;
  kind: string;
  detail?: string;
  actor?: string;
};

export function getAdminOrderTimeline(orderId: string, signal?: AbortSignal) {
  return apiGet<OrderTimelineEntry[]>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/timeline`,
    signal,
  );
}
