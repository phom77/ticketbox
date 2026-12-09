import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight } from 'lucide-react';
import { Link, Navigate, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { getUnreadNotificationCount } from '../../api/notifications';
import { api, ApiClientError } from '../../api/client';
import { getMyOrders, type Order, type OrderStatus } from '../../api/orders';
import { BuyerState } from '../../components/audience';
import { PanelSkeleton } from '../../components/audience';
import { Button, ButtonLink, Field, SegmentedControl, TextInput } from '../../components/audience';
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
import { AccountPreferences, AccountSecurity } from './AccountSettings';
import { Note, StatusTag, WalletHeader } from './WalletParts';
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
const providerKeys = {
  MOCK: 'customer:account_providerMock',
  MOMO: 'customer:account_providerMomo',
  VNPAY: 'customer:account_providerVnpay',
} as const;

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
  ['profile', '/account', 'customer:profilePage_hoSo'],
  ['orders', '/account/orders', 'customer:profilePage_lichSuDonHang'],
  ['security', '/account/security', 'customer:account_security'],
  ['preferences', '/account/preferences', 'customer:account_preferences'],
] as const;

/** The account sidebar: who is signed in, the account sections, the wallet and inbox, and sign out. */
export function AccountNav() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getUnreadNotificationCount(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setUnread(result.count);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <aside className="wl-side">
      {user ? (
        <div className="wl-side-id">
          <strong>{user.fullName}</strong>
          <span>{user.email}</span>
        </div>
      ) : null}
      <nav className="wl-nav" aria-label={t('customer:profilePage_cacMucHoSo')}>
        {accountSections.map(([key, to, label]) => (
          <NavLink key={key} to={to} end>
            {t(label)}
          </NavLink>
        ))}
        <NavLink to="/my-tickets">{t('wallet:account_myTickets')}</NavLink>
        <NavLink to="/notifications">
          {t('wallet:account_notifications')}
          {unread > 0 ? (
            <span className="wl-nav-count">
              <span aria-hidden="true">{unread > 99 ? '99+' : unread}</span>
              <span className="sr-only">{t('wallet:account_unread', { count: unread })}</span>
            </span>
          ) : null}
        </NavLink>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/');
          }}
        >
          {t('wallet:account_signOut')}
        </button>
      </nav>
    </aside>
  );
}

const sectionCopy = {
  profile: ['customer:profilePage_hoSo', 'wallet:profile_intro'],
  orders: ['customer:profilePage_lichSuDonHang', 'wallet:orders_intro'],
  security: ['customer:account_security', 'customer:account_securityBody'],
  preferences: ['customer:account_preferences', 'wallet:preferences_help'],
} as const;

export function ProfilePage({ section = 'profile' }: { section?: AccountSection }) {
  const { t } = useTranslation();
  const { user, token } = useAuth();
  const sessionKey = JSON.stringify([user?.id, token]);
  const [title, description] = sectionCopy[section];
  const header = <WalletHeader title={t(title)} description={t(description)} level={1} />;

  return (
    <div className="wl-page">
      <div className="wl-account">
        <AccountNav />
        {section === 'orders' ? (
          <div className="wl-stack">
            {header}
            <OrderHistory key={sessionKey} />
          </div>
        ) : (
          <div className="wl-panel">
            {header}
            {section === 'security' ? (
              <AccountSecurity />
            ) : section === 'preferences' ? (
              <AccountPreferences />
            ) : (
              <ProfilePanel key={sessionKey} />
            )}
          </div>
        )}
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
    <section className="wl-panel-section" aria-labelledby={headingId} tabIndex={-1}>
      <h2 className="wl-subhead" id={headingId}>
        {t('customer:profilePage_personalDetails')}
      </h2>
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
    </section>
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
        <form className="wl-form-grid" onSubmit={save} aria-busy={saving} noValidate>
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
          <Field
            label={t('customer:profilePage_diaChiEmail')}
            hint={t('wallet:account_emailFixed')}
          >
            <TextInput type="email" autoComplete="email" value={profile.email} readOnly />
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
          <div className="wl-form-actions">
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
            <Button variant="primary" type="submit" loading={saving}>
              {t(saving ? 'customer:profilePage_saving' : 'customer:profilePage_saveChanges')}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <dl className="wl-fields">
            <div>
              <dt>{t('customer:profilePage_fullName')}</dt>
              <dd>{profile.fullName}</dd>
            </div>
            <div>
              <dt>{t('customer:profilePage_diaChiEmail')}</dt>
              <dd>{profile.email}</dd>
            </div>
            <div>
              <dt>{t('customer:profilePage_phoneNumber')}</dt>
              <dd>{profile.phone || t('customer:profilePage_chuaCapNhat')}</dd>
            </div>
          </dl>
          <p className="wl-muted">{t('wallet:account_emailFixed')}</p>
          <div className="wl-form-actions">
            <Button variant="primary" ref={editButton} onClick={edit}>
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
    <section className="wl-stack" aria-label={t('customer:profilePage_lichSuDonHang')}>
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
            <OrderCard key={order.id} order={order} status={status} />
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

function OrderCard({ order, status }: { order: Order; status: OrderStatus }) {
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

  const provider = order.provider ? t(providerKeys[order.provider]) : null;
  return (
    <article className="wl-order" aria-labelledby={headingId}>
      <div className="wl-order-main">
        <div className="wl-order-top">
          {order.referenceCode ? <span className="wl-mono">{order.referenceCode}</span> : null}
          <StatusTag tone={orderStatusTones[status]}>{t(orderStatusKeys[status])}</StatusTag>
        </div>
        <h3 className="wl-order-title" id={headingId}>
          <Link to={`/account/orders/${orderId}`}>
            {view.title}
            {' ('}
            {seats.length
              ? seats.join(', ')
              : t('customer:account_ticketQuantity', { count: quantity })}
            {')'}
          </Link>
        </h3>
        <div className="wl-meta">
          <span>
            {t('customer:profilePage_orderDate')}{' '}
            <time dateTime={order.createdAt}>{dateTime.format(new Date(order.createdAt))}</time>
          </span>
          {provider ? <span>{provider}</span> : null}
          <span>
            {t('customer:profilePage_orderTotal')}{' '}
            <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
          </span>
          {Number.isFinite(dateTimestamp) ? (
            <span>
              {t('customer:account_eventDate')}{' '}
              <time dateTime={view.date}>{dateTime.format(dateTimestamp)}</time>
            </span>
          ) : null}
          {canResume ? (
            <span>
              {t('customer:profilePage_reservedUntil')}{' '}
              <time dateTime={order.expiresAt}>{dateTime.format(deadline)}</time>
            </span>
          ) : null}
        </div>
      </div>
      <div className="wl-order-side">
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
        <ButtonLink to={`/account/orders/${orderId}`}>{t('customer:account_viewOrder')}</ButtonLink>
      </div>
    </article>
  );
}
