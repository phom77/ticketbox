import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  CalendarClock,
  CalendarX,
  CheckCheck,
  RefreshCw,
  RotateCcw,
  Send,
  Ticket,
  type LucideIcon,
} from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  getNotifications,
  isNotificationAccessDenied,
  markNotificationRead,
  type NotificationItem,
} from '../../api/notifications';
import type { PublicLayoutContext } from '../../components/layout/PublicLayout';
import { dateFormatter } from '../../data/formatters';
import { useAuth } from '../../features/auth/AuthContext';
import { groupByDay, notificationDestination } from '../../features/notification/inbox';
import { Badge, Button, ButtonLink, BuyerState, SegmentedControl } from '../../components/audience';
import './NotificationsPage.css';
import './wallet.css';
import { AccountNav } from './ProfilePage';

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });
const noticesPerPage = 50;

type InboxPage = {
  items: NotificationItem[];
  nextPage: number | null;
};

const noticeLabels = new Map([
  ['PAYMENT_SUCCEEDED', 'notificationsPage_ticketConfirmation'],
  ['CONCERT_REMINDER', 'notificationsPage_eventReminder'],
  ['ORDER_REFUNDED', 'notificationsPage_orderRefunded'],
  ['EVENT_CANCELLED', 'notificationsPage_eventCancelled'],
  ['EVENT_POSTPONED', 'notificationsPage_eventPostponed'],
  ['TICKET_TRANSFER_OFFERED', 'notificationsPage_ticketTransfer'],
  ['TICKET_TRANSFER_ACCEPTED', 'notificationsPage_ticketTransfer'],
  ['TICKET_TRANSFER_DECLINED', 'notificationsPage_ticketTransfer'],
  ['TICKET_TRANSFER_CANCELLED', 'notificationsPage_ticketTransfer'],
  ['TICKET_TRANSFER_EXPIRED', 'notificationsPage_ticketTransfer'],
  ['REFUND_REQUEST_RECEIVED', 'notificationsPage_refundRequest'],
  ['REFUND_REQUEST_APPROVED', 'notificationsPage_refundRequest'],
  ['REFUND_REQUEST_REJECTED', 'notificationsPage_refundRequest'],
]);

export function NotificationsPage() {
  const { user, token } = useAuth();
  return user && token ? <NotificationsInbox key={user.id + ':' + token} /> : null;
}

function NotificationsInbox() {
  const { t } = useTranslation('customer');
  const { refreshUnreadNotifications, clearUnreadNotifications } =
    useOutletContext<PublicLayoutContext>();
  const [inbox, setInbox] = useState<InboxPage | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [loadingPage, setLoadingPage] = useState<number | null>(0);
  const [failedPage, setFailedPage] = useState<number | 'denied' | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markAllFailed, setMarkAllFailed] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [failedReads, setFailedReads] = useState<Set<string>>(new Set());
  const listRequest = useRef<AbortController>();
  const readRequest = useRef<AbortController>();
  const confirmedReads = useRef(new Map<string, string | null>());
  const focusAfterRead = useRef<HTMLElement[]>([]);
  const filterGroup = useRef<HTMLDivElement>(null);

  const clearInbox = useCallback(() => {
    listRequest.current?.abort();
    readRequest.current?.abort();
    readRequest.current = undefined;
    confirmedReads.current.clear();
    focusAfterRead.current = [];
    setInbox(null);
    setLoadingPage(null);
    setFailedPage('denied');
    setSavingId(null);
    setMarkingAll(false);
    setFailedReads(new Set());
    clearUnreadNotifications();
  }, [clearUnreadNotifications]);

  const loadPage = useCallback(
    async (number: number) => {
      if (listRequest.current && !listRequest.current.signal.aborted) return;
      const request = new AbortController();
      listRequest.current = request;
      setLoadingPage(number);
      setFailedPage(null);
      try {
        const page = await getNotifications(number, noticesPerPage, request.signal);
        if (request.signal.aborted) return;
        const appItems = page.content
          .filter((item) => item.channel === 'APP')
          .map((item) => {
            // A list request can finish after a later read has been confirmed.
            const knownReadAt = confirmedReads.current.get(item.id);
            return knownReadAt === undefined || item.read
              ? item
              : { ...item, read: true, readAt: knownReadAt };
          });
        setInbox((current) => {
          const items = new Map(
            (number === 0 ? [] : (current?.items ?? [])).map((item) => [item.id, item]),
          );
          for (const item of appItems) {
            const existing = items.get(item.id);
            items.set(item.id, existing?.read && !item.read ? existing : item);
          }
          return { items: [...items.values()], nextPage: page.last ? null : page.number + 1 };
        });
      } catch (error) {
        if (request.signal.aborted) return;
        if (isNotificationAccessDenied(error)) clearInbox();
        else setFailedPage(number);
      } finally {
        if (!request.signal.aborted) {
          listRequest.current = undefined;
          setLoadingPage(null);
        }
      }
    },
    [clearInbox],
  );

  useEffect(() => {
    void loadPage(0);
    return () => {
      listRequest.current?.abort();
      readRequest.current?.abort();
    };
  }, [loadPage]);

  useLayoutEffect(() => {
    if (focusAfterRead.current.length === 0) return;
    const target = focusAfterRead.current.find((article) => article.isConnected);
    focusAfterRead.current = [];
    (
      target?.querySelector<HTMLButtonElement>('.inbox-mark-read') ??
      target ??
      filterGroup.current?.querySelector<HTMLElement>('[data-value="unread"]')
    )?.focus();
  }, [inbox]);

  function refresh() {
    if (listRequest.current && !listRequest.current.signal.aborted) return;
    void loadPage(0);
    refreshUnreadNotifications();
  }

  async function markRead(item: NotificationItem, button: HTMLButtonElement) {
    if (readRequest.current || item.read) return;
    const request = new AbortController();
    readRequest.current = request;
    setSavingId(item.id);
    setFailedReads((current) => {
      if (!current.has(item.id)) return current;
      const next = new Set(current);
      next.delete(item.id);
      return next;
    });

    try {
      const { data } = await markNotificationRead(item.id, request.signal);
      if (request.signal.aborted) return;
      if (data.read) {
        confirmedReads.current.set(item.id, data.readAt);
        const row = button.closest('li');
        if (row && document.activeElement === button) {
          focusAfterRead.current = [
            row,
            row.nextElementSibling,
            row.previousElementSibling,
          ].flatMap((element) => element?.querySelector<HTMLElement>('article') ?? []);
        }
      }
      setInbox(
        (current) =>
          current && {
            ...current,
            items: current.items.map((existing) => (existing.id === item.id ? data : existing)),
          },
      );
      refreshUnreadNotifications();
    } catch (error) {
      if (request.signal.aborted) return;
      if (isNotificationAccessDenied(error)) clearInbox();
      else setFailedReads((current) => new Set(current).add(item.id));
    } finally {
      if (!request.signal.aborted) {
        readRequest.current = undefined;
        setSavingId(null);
      }
    }
  }

  async function markAllRead() {
    if (readRequest.current || !inbox) return;
    const pending = inbox.items.filter((item) => !item.read);
    if (pending.length === 0) return;
    const request = new AbortController();
    readRequest.current = request;
    setMarkingAll(true);
    setMarkAllFailed(false);
    let failed = false;
    try {
      for (const item of pending) {
        try {
          const { data } = await markNotificationRead(item.id, request.signal);
          if (request.signal.aborted) return;
          if (data.read) {
            confirmedReads.current.set(item.id, data.readAt);
            setInbox(
              (current) =>
                current && {
                  ...current,
                  items: current.items.map((existing) =>
                    existing.id === item.id ? data : existing,
                  ),
                },
            );
          }
        } catch (error) {
          if (request.signal.aborted) return;
          if (isNotificationAccessDenied(error)) {
            clearInbox();
            return;
          }
          failed = true;
        }
      }
      setMarkAllFailed(failed);
      refreshUnreadNotifications();
    } finally {
      if (!request.signal.aborted) {
        readRequest.current = undefined;
        setMarkingAll(false);
      }
    }
  }

  const visibleItems = onlyUnread ? inbox?.items.filter((item) => !item.read) : inbox?.items;
  const loadFailure =
    failedPage === 'denied'
      ? 'notificationsPage_accessDenied'
      : inbox
        ? 'notificationsPage_refreshError'
        : 'notificationsPage_loadError';
  const olderFailure = typeof failedPage === 'number' && failedPage > 0;
  const nextPage = inbox?.nextPage ?? null;

  return (
    <div className="wl-page">
      <div className="wl-account">
        <AccountNav />
        <section className="wl-stack inbox-page" aria-labelledby="notifications-title">
          <header className="wl-head">
            <div className="wl-head-copy">
              <h1 id="notifications-title">{t('customer:notificationsPage_heading')}</h1>
              <p>{t('discover:notifications_subtitle')}</p>
            </div>
            {inbox ? (
              <div className="wl-head-aside inbox-header-actions">
                {inbox.items.some((item) => !item.read) ? (
                  <Button
                    icon={<CheckCheck size={17} aria-hidden="true" />}
                    onClick={() => void markAllRead()}
                    aria-disabled={markingAll || undefined}
                  >
                    {t(
                      markingAll
                        ? 'customer:notificationsPage_markingAll'
                        : 'customer:notificationsPage_markAll',
                    )}
                  </Button>
                ) : null}
                <Button
                  icon={
                    <RefreshCw
                      size={17}
                      aria-hidden="true"
                      className={loadingPage === 0 ? 'aud-spin' : undefined}
                    />
                  }
                  onClick={refresh}
                  aria-disabled={loadingPage !== null || undefined}
                >
                  {t('customer:notificationsPage_refresh')}
                </Button>
              </div>
            ) : null}
          </header>

          <div ref={filterGroup}>
            <SegmentedControl<'all' | 'unread'>
              label={t('customer:notificationsPage_filters')}
              appearance="chips"
              value={onlyUnread ? 'unread' : 'all'}
              onChange={(value) => setOnlyUnread(value === 'unread')}
              options={[
                { value: 'all', label: t('customer:notificationsPage_all') },
                { value: 'unread', label: t('customer:notificationsPage_unread') },
              ]}
            />
          </div>

          {failedPage === 0 || failedPage === 'denied' ? (
            <BuyerState
              tone="error"
              actions={
                <Button onClick={refresh}>{t('customer:notificationsPage_tryAgain')}</Button>
              }
            >
              {t(loadFailure)}
            </BuyerState>
          ) : null}

          {inbox === null && loadingPage !== null ? (
            <div role="status">
              <span className="sr-only">{t('customer:notificationsPage_loading')}</span>
              <div className="aud-skeleton-rows" aria-hidden="true">
                <span className="aud-skeleton inbox-skeleton" />
                <span className="aud-skeleton inbox-skeleton" />
                <span className="aud-skeleton inbox-skeleton" />
              </div>
            </div>
          ) : null}

          {markAllFailed ? (
            <p className="inbox-read-error" role="alert">
              {t('customer:notificationsPage_markAllError')}
            </p>
          ) : null}

          {visibleItems?.length ? (
            <>
              {(() => {
                const groups = groupByDay(visibleItems, new Date());
                return (
                  [
                    ['today', groups.today],
                    ['earlier', groups.earlier],
                  ] as const
                ).map(([key, items]) =>
                  items.length ? (
                    <section
                      key={key}
                      className="inbox-group"
                      aria-labelledby={`inbox-group-${key}`}
                    >
                      <h2 id={`inbox-group-${key}`} className="inbox-group-title">
                        {t(
                          key === 'today'
                            ? 'customer:notificationsPage_today'
                            : 'customer:notificationsPage_earlier',
                        )}
                      </h2>
                      <ul
                        className="inbox-feed"
                        role="list"
                        aria-label={t('customer:notificationsPage_list')}
                      >
                        {items.map((item) => (
                          <li key={item.id}>
                            <NotificationCard
                              item={item}
                              failed={failedReads.has(item.id)}
                              saving={savingId === item.id}
                              locked={savingId !== null || markingAll}
                              onMarkRead={(button) => void markRead(item, button)}
                            />
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null,
                );
              })()}
              <p className="inbox-preferences">
                {t('customer:notificationsPage_preferencesHint')}{' '}
                <Link className="aud-link" to="/account/preferences">
                  {t('customer:notificationsPage_preferencesLink')}
                </Link>
              </p>
            </>
          ) : inbox ? (
            <BuyerState
              tone="empty"
              headingLevel={2}
              title={t(
                inbox.nextPage !== null
                  ? 'notificationsPage_noMatches'
                  : onlyUnread
                    ? 'notificationsPage_noUnread'
                    : 'notificationsPage_empty',
              )}
            >
              {inbox.nextPage !== null ? t('customer:notificationsPage_partialEmpty') : null}
            </BuyerState>
          ) : null}

          {nextPage !== null ? (
            <div className="inbox-pagination">
              {olderFailure && (
                <p className="inbox-read-error" role="alert">
                  {t('customer:notificationsPage_olderError')}
                </p>
              )}
              <Button
                onClick={() => void loadPage(nextPage)}
                aria-disabled={loadingPage !== null || undefined}
              >
                {t(
                  loadingPage !== null && loadingPage > 0
                    ? 'notificationsPage_loadingOlder'
                    : olderFailure
                      ? 'notificationsPage_tryAgain'
                      : 'notificationsPage_loadOlder',
                )}
              </Button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

const typeIcons: Record<string, LucideIcon> = {
  PAYMENT_SUCCEEDED: Ticket,
  CONCERT_REMINDER: Bell,
  ORDER_REFUNDED: RotateCcw,
  EVENT_CANCELLED: CalendarX,
  EVENT_POSTPONED: CalendarClock,
  TICKET_TRANSFER_OFFERED: Send,
  TICKET_TRANSFER_ACCEPTED: Send,
  TICKET_TRANSFER_DECLINED: Send,
  TICKET_TRANSFER_CANCELLED: Send,
  TICKET_TRANSFER_EXPIRED: Send,
  REFUND_REQUEST_RECEIVED: RotateCcw,
  REFUND_REQUEST_APPROVED: RotateCcw,
  REFUND_REQUEST_REJECTED: RotateCcw,
};

function NotificationCard({
  item,
  failed,
  saving,
  locked,
  onMarkRead,
}: {
  item: NotificationItem;
  failed: boolean;
  saving: boolean;
  locked: boolean;
  onMarkRead: (button: HTMLButtonElement) => void;
}) {
  const { t } = useTranslation('customer');
  const typeLabel = t(noticeLabels.get(item.eventType) ?? 'notificationsPage_genericType');
  const subject = item.subject?.trim() ? item.subject : typeLabel;
  const action = notificationDestination(item.eventType);
  const headingId = useId();
  const Icon = typeIcons[item.eventType] ?? Bell;

  return (
    <article
      className="inbox-entry"
      data-unread={!item.read || undefined}
      tabIndex={-1}
      aria-labelledby={headingId}
    >
      <span className="inbox-icon" aria-hidden="true">
        <Icon size={20} />
      </span>
      <div className="inbox-content">
        <div className="inbox-meta">
          {subject !== typeLabel && <span>{typeLabel}</span>}
          <time dateTime={item.createdAt}>{dateTime.format(new Date(item.createdAt))}</time>
          <Badge tone={item.read ? 'neutral' : 'info'} dot={!item.read}>
            {t(item.read ? 'notificationsPage_read' : 'notificationsPage_unread')}
          </Badge>
        </div>
        <h3 id={headingId}>{subject}</h3>
        <p>{item.body}</p>
        {failed && (
          <p className="inbox-read-error" role="alert">
            {t('customer:notificationsPage_readError')}
          </p>
        )}
      </div>
      {(action || !item.read) && (
        <div className="inbox-actions">
          {action && <ButtonLink to={action.to}>{t(action.label)}</ButtonLink>}
          {!item.read && (
            <Button
              variant="ghost"
              className="inbox-mark-read"
              aria-describedby={headingId}
              aria-disabled={locked || undefined}
              onClick={(event) => onMarkRead(event.currentTarget)}
            >
              {t(
                saving
                  ? 'notificationsPage_markingRead'
                  : failed
                    ? 'notificationsPage_tryAgain'
                    : 'notificationsPage_markRead',
              )}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
