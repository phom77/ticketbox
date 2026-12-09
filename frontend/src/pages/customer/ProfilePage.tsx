import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight,
  ClipboardList,
  Settings2,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';
import { Link, Navigate, NavLink, useSearchParams } from 'react-router-dom';
import { api, ApiClientError } from '../../api/client';
import { getMyOrders, type Order, type OrderStatus } from '../../api/orders';
import { BuyerState } from '../../components/feedback/BuyerState';
import { PanelSkeleton } from '../../components/feedback/Skeleton';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  DescriptionList,
  Field,
  PageHeader,
  SegmentedControl,
  TextInput,
} from '../../components/ui';
import { dateFormatter } from '../../data/formatters';
import { formatPrice } from '../../features/price/price';
import { useAuth, type UserSummary } from '../../features/auth/AuthContext';
import {
  displayedOrderStatus,
  orderDeadline,
  orderStatusKeys,
  orderStatusTones,
  seatSummary,
} from '../../features/account/orders';
import { orderView } from '../../features/event/eventView';
import { useEventPosters } from '../../features/event/useEventPosters';
import { AccountPreferences, AccountSecurity } from './AccountSettings';
import { Note, Poster } from './WalletParts';
import './wallet.css';

type UserProfile = UserSummary & { phone: string | null };
type ProfileFeedback =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string; field?: 'fullName' };

const orderFilters = [
  ['all', 'customer:profilePage_allOrders'],
  ['action', 'customer:profilePage_needsAction'],
  ['paid', orderStatusKeys.PAID],
  ['closed', 'customer:profilePage_closedOrders'],
] as const;
type OrderFilter = (typeof orderFilters)[number][0];

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

function getProfile(signal: AbortSignal) {
  return api.get<unknown, UserProfile>('/api/users/me/profile', { signal });
}

function useAccountData<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ data: T } | { error: unknown }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ error });
      });
    return () => controller.abort();
  }, [load, attempt]);

  return {
    state,
    retry() {
      setState(undefined);
      setAttempt((value) => value + 1);
    },
  };
}

export type AccountSection = 'profile' | 'orders' | 'security' | 'preferences';

/** The old /profile address: send the buyer to the matching account section. */
export function LegacyProfileRedirect() {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  return (
    <Navigate
      to={tab === 'tickets' ? '/my-tickets' : tab === 'orders' ? '/account/orders' : '/account'}
      replace
    />
  );
}

const accountSections = [
  ['profile', '/account', UserRound, 'customer:profilePage_hoSo'],
  ['orders', '/account/orders', ClipboardList, 'customer:profilePage_lichSuDonHang'],
  ['security', '/account/security', ShieldCheck, 'customer:account_security'],
  ['preferences', '/account/preferences', Settings2, 'customer:account_preferences'],
] as const;

export function AccountNav() {
  const { t } = useTranslation();
  return (
    <nav className="wl-nav" aria-label={t('customer:profilePage_cacMucHoSo')}>
      {accountSections.map(([key, to, Icon, label]) => (
        <NavLink key={key} to={to} end>
          <Icon size={18} aria-hidden="true" />
          {t(label)}
        </NavLink>
      ))}
    </nav>
  );
}

export function ProfilePage({ section = 'profile' }: { section?: AccountSection }) {
  const { t } = useTranslation();
  const { user, token } = useAuth();
  const sessionKey = JSON.stringify([user?.id, token]);

  return (
    <div className="wl-page">
      <PageHeader
        title={t('customer:profilePage_accountTitle')}
        description={t('wallet:account_intro')}
        actions={
          <ButtonLink icon={<Ticket size={18} aria-hidden="true" />} to="/my-tickets">
            {t('customer:myTicketsPage_myTickets')}
          </ButtonLink>
        }
      />
      <div className="wl-account">
        <AccountNav />
        <div className="wl-stack">
          {section === 'orders' ? (
            <OrderHistory key={sessionKey} />
          ) : section === 'security' ? (
            <AccountSecurity />
          ) : section === 'preferences' ? (
            <AccountPreferences />
          ) : (
            <ProfilePanel key={sessionKey} />
          )}
        </div>
      </div>
    </div>
  );
}

function ProfilePanel() {
  const { t } = useTranslation();
  const { state, retry } = useAccountData(getProfile);
  const headingId = useId();
  const profile = state && 'data' in state ? state.data : undefined;

  return (
    <Card title={t('customer:profilePage_personalDetails')} id={headingId} tabIndex={-1}>
      <div className="wl-stack">
        {!state ? (
          <p className="wl-muted" role="status">
            {t('customer:profilePage_dangTaiHoSo')}
          </p>
        ) : null}
        {state && 'error' in state ? (
          <AccountLoadError
            title={t('customer:profilePage_khongTheMoHoSo')}
            fallback={t('customer:profilePage_khongTheTaiHoSo')}
            error={state.error}
            retry={() => {
              retry();
            }}
          />
        ) : null}
        {profile ? <ProfileDetails initialProfile={profile} /> : null}
      </div>
    </Card>
  );
}

function ProfileDetails({ initialProfile }: { initialProfile: UserProfile }) {
  const { t } = useTranslation();
  const { updateUserSummary, token } = useAuth();
  const [profile, setProfile] = useState(initialProfile);
  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [phone, setPhone] = useState(initialProfile.phone ?? '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<ProfileFeedback>();
  const feedbackId = useId();
  const invalidName = feedback?.kind === 'error' && feedback.field === 'fullName';
  const editor = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const returnToEditButton = useRef(false);
  const saveRequest = useRef<AbortController>();

  useEffect(() => () => saveRequest.current?.abort(), []);
  useEffect(() => {
    if (editing) {
      editor.current?.focus();
    } else if (returnToEditButton.current) {
      returnToEditButton.current = false;
      editButton.current?.focus();
    }
  }, [editing]);

  function edit() {
    setFeedback(undefined);
    setEditing(true);
  }

  function closeEditor(savedProfile: UserProfile) {
    setFullName(savedProfile.fullName);
    setPhone(savedProfile.phone ?? '');
    returnToEditButton.current = true;
    setEditing(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const nextName = fullName.trim();
    if (!nextName) {
      setFeedback({
        kind: 'error',
        message: t('customer:profilePage_vuiLongNhapHoTen'),
        field: 'fullName',
      });
      editor.current?.focus();
      return;
    }

    const controller = new AbortController();
    saveRequest.current = controller;
    setFeedback(undefined);
    setSaving(true);
    try {
      const updated = await api.patch<unknown, UserProfile>(
        '/api/users/me/profile',
        {
          fullName: nextName,
          phone: phone.trim() || null,
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      setProfile(updated);
      closeEditor(updated);
      updateUserSummary(
        { id: updated.id, email: updated.email, fullName: updated.fullName, role: updated.role },
        token,
      );
      setFeedback({
        kind: 'success',
        message: t('customer:profilePage_capNhatThongTinCaNhanThanh'),
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setFeedback({
        kind: 'error',
        message:
          error instanceof ApiClientError
            ? error.message
            : t('customer:profilePage_capNhatThatBaiVuiLongThu'),
      });
    } finally {
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <>
      {feedback ? (
        <div id={feedbackId}>
          <Note
            tone={feedback.kind === 'error' ? 'danger' : 'success'}
            role={feedback.kind === 'error' ? 'alert' : 'status'}
          >
            {feedback.message}
          </Note>
        </div>
      ) : null}
      {editing ? (
        <form className="wl-form" onSubmit={save} aria-busy={saving} noValidate>
          <Field label={t('customer:profilePage_fullName')} required>
            <TextInput
              autoComplete="name"
              ref={editor}
              maxLength={255}
              value={fullName}
              readOnly={saving}
              aria-invalid={invalidName || undefined}
              aria-describedby={invalidName ? feedbackId : undefined}
              onChange={(event) => {
                setFullName(event.target.value);
                if (invalidName) setFeedback(undefined);
              }}
            />
          </Field>
          <Field label={t('customer:profilePage_phoneNumber')}>
            <TextInput
              type="tel"
              autoComplete="tel"
              maxLength={20}
              value={phone}
              readOnly={saving}
              onChange={(event) => setPhone(event.target.value)}
            />
          </Field>
          <div className="wl-actions">
            <Button variant="primary" type="submit" loading={saving}>
              {t(saving ? 'customer:profilePage_saving' : 'customer:profilePage_saveChanges')}
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                if (saving) return;
                setFeedback(undefined);
                closeEditor(profile);
              }}
            >
              {t('customer:profilePage_cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <DescriptionList
            items={[
              { label: t('customer:profilePage_fullName'), value: profile.fullName },
              { label: t('customer:profilePage_diaChiEmail'), value: profile.email },
              {
                label: t('customer:profilePage_phoneNumber'),
                value: profile.phone || t('customer:profilePage_chuaCapNhat'),
              },
            ]}
          />
          <p className="wl-muted">{t('wallet:account_emailFixed')}</p>
          <div className="wl-actions">
            <Button ref={editButton} onClick={edit}>
              {t('customer:profilePage_edit')}
            </Button>
          </div>
        </>
      )}
    </>
  );
}

export function AccountLoadError({
  title,
  fallback,
  error,
  retry,
}: {
  title: string;
  fallback: string;
  error: unknown;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const isForbidden = error instanceof ApiClientError && error.status === 403;
  return (
    <BuyerState
      tone="error"
      headingLevel={3}
      title={title}
      actions={<Button onClick={retry}>{t('customer:profilePage_thuLai')}</Button>}
    >
      {isForbidden ? t('customer:profilePage_taiKhoanHienTaiKhongCoQuyen') : fallback}
    </BuyerState>
  );
}

function orderCategory(status: OrderStatus): Exclude<OrderFilter, 'all'> {
  if (status === 'AWAITING_PAYMENT') return 'action';
  return status === 'PAID' ? 'paid' : 'closed';
}

function useOrderTime(orders: Order[]) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const nextExpiry = orders.reduce((next, order) => {
      const expiry = orderDeadline(order);
      return order.status === 'AWAITING_PAYMENT' && expiry > now ? Math.min(next, expiry) : next;
    }, Infinity);
    if (!Number.isFinite(nextExpiry)) return;
    const timeout = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, Math.min(nextExpiry - Date.now(), 2_147_483_647)),
    );
    return () => window.clearTimeout(timeout);
  }, [now, orders]);
  return now;
}

function OrderHistory() {
  const { t } = useTranslation();
  const { state, retry } = useAccountData(getMyOrders);
  const orders = state && 'data' in state ? state.data : undefined;

  return (
    <section className="wl-stack" aria-labelledby="order-history-title">
      <div>
        <h2 className="wl-heading" id="order-history-title">
          {t('customer:profilePage_lichSuDonHang')}
        </h2>
        <p className="wl-muted">{t('wallet:orders_intro')}</p>
      </div>
      {!state ? <PanelSkeleton rows={3} label={t('customer:profilePage_loadingOrders')} /> : null}
      {state && 'error' in state ? (
        <AccountLoadError
          title={t('customer:profilePage_ordersUnavailable')}
          fallback={t('customer:profilePage_ordersRetryDetails')}
          error={state.error}
          retry={retry}
        />
      ) : null}
      {orders?.length === 0 ? (
        <BuyerState
          tone="empty"
          headingLevel={3}
          title={t('customer:profilePage_chuaCoDonHang')}
          actions={
            <ButtonLink variant="primary" to="/">
              {t('customer:myTicketsPage_browseEvents')}
            </ButtonLink>
          }
        >
          {t('customer:profilePage_cacDonMuaVeSeXuatHien')}
        </BuyerState>
      ) : null}
      {orders?.length ? <OrderList orders={orders} /> : null}
    </section>
  );
}

function OrderList({ orders }: { orders: Order[] }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const group = useRef<HTMLDivElement>(null);
  const now = useOrderTime(orders);
  const posterIds = useMemo(
    () => orders.map((order) => order.eventId ?? order.concertId),
    [orders],
  );
  const posterFor = useEventPosters(posterIds);
  const rows = orders.map((order) => ({ order, status: displayedOrderStatus(order, now) }));
  const visible =
    filter === 'all' ? rows : rows.filter(({ status }) => orderCategory(status) === filter);

  return (
    <>
      <div ref={group}>
        <SegmentedControl<OrderFilter>
          appearance="chips"
          label={t('customer:profilePage_orderStatus')}
          value={filter}
          onChange={setFilter}
          options={orderFilters.map(([value, key]) => ({ value, label: t(key) }))}
        />
      </div>
      {visible.length > 0 ? (
        <div className="wl-list">
          {visible.map(({ order, status }) => (
            <OrderCard
              key={order.id}
              order={order}
              status={status}
              poster={posterFor(order.eventId ?? order.concertId)}
            />
          ))}
        </div>
      ) : (
        <BuyerState
          tone="empty"
          headingLevel={3}
          title={t('customer:profilePage_noMatchingOrders')}
          actions={
            <Button
              onClick={() => {
                setFilter('all');
                queueMicrotask(() =>
                  group.current?.querySelector<HTMLElement>('[data-value="all"]')?.focus(),
                );
              }}
            >
              {t('customer:myTicketsPage_clearFilter')}
            </Button>
          }
        />
      )}
    </>
  );
}

function OrderCard({
  order,
  status,
  poster,
}: {
  order: Order;
  status: OrderStatus;
  poster: string | null;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const orderId = encodeURIComponent(order.id);
  const concertId = order.concertId ? encodeURIComponent(order.concertId) : '';
  const deadline = orderDeadline(order);
  const canResume = status === 'AWAITING_PAYMENT' && Number.isFinite(deadline);
  const view = orderView(order);
  const dateTimestamp = Date.parse(view.date);
  const { seats, quantity } = seatSummary(order);
  const canCheck = !canResume && (status === 'AWAITING_PAYMENT' || status === 'EXPIRED');

  return (
    <article className="wl-order" aria-labelledby={headingId}>
      <div className="wl-order-head">
        <Poster src={view.image ?? poster} title={view.title} />
        <div>
          <h3 className="wl-order-title" id={headingId}>
            <Link to={`/account/orders/${orderId}`}>{view.title}</Link>
          </h3>
          <div className="wl-meta">
            {order.referenceCode ? (
              <span>
                {t('customer:profilePage_order')} <strong>{order.referenceCode}</strong>
              </span>
            ) : null}
            <span>
              {t('customer:profilePage_orderDate')}{' '}
              <time dateTime={order.createdAt}>{dateTime.format(new Date(order.createdAt))}</time>
            </span>
            {Number.isFinite(dateTimestamp) ? (
              <span>
                {t('customer:account_eventDate')}{' '}
                <time dateTime={view.date}>{dateTime.format(dateTimestamp)}</time>
              </span>
            ) : null}
            {view.venue ? <span>{view.venue}</span> : null}
            <span>
              {seats.length
                ? seats.join(', ')
                : t('customer:account_ticketQuantity', { count: quantity })}
            </span>
            {canResume ? (
              <span>
                {t('customer:profilePage_reservedUntil')}{' '}
                <time dateTime={order.expiresAt}>{dateTime.format(deadline)}</time>
              </span>
            ) : null}
          </div>
        </div>
        <Badge tone={orderStatusTones[status]}>{t(orderStatusKeys[status])}</Badge>
      </div>
      <ul className="wl-lines">
        {order.items.map((item) => (
          <li key={item.id ?? item.ticketTypeId}>
            <span>
              {item.ticketTypeName} × {item.quantity}
            </span>
            <span>
              {formatPrice(item.subtotal ?? item.unitPrice * item.quantity, order.currency)}
            </span>
          </li>
        ))}
      </ul>
      <div className="wl-order-foot">
        <div className="wl-total" data-flat="">
          <span>{t('customer:profilePage_orderTotal')}</span>
          <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
        </div>
        <div className="wl-actions">
          <ButtonLink to={`/account/orders/${orderId}`}>
            {t('customer:account_viewOrder')}
          </ButtonLink>
          {canResume ? (
            <ButtonLink variant="primary" to={`/checkout?orderId=${orderId}`}>
              {t('customer:profilePage_tiepTucThanhToan')}
            </ButtonLink>
          ) : null}
          {canCheck ? (
            <ButtonLink to={`/payment/result?orderId=${orderId}`}>
              {t('customer:profilePage_checkPayment')}
            </ButtonLink>
          ) : null}
          {status === 'PAID' ? (
            <ButtonLink
              variant="primary"
              iconEnd={<ArrowUpRight size={17} aria-hidden="true" />}
              to={concertId ? `/my-tickets?concertId=${concertId}` : '/my-tickets'}
            >
              {t(
                concertId
                  ? 'customer:profilePage_viewEventTickets'
                  : 'customer:myTicketsPage_myTickets',
              )}
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </article>
  );
}
