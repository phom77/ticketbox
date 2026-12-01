import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Mail, RotateCw, Send } from 'lucide-react';
import {
  getAdminNotifications,
  retryAdminNotification,
  sendAdminConcertReminder,
} from '../../api/admin';
import { isRequestCanceled } from '../../api/client';
import type { Page } from '../../api/concerts';
import type { NotificationItem, NotificationStatus } from '../../api/notifications';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { EventPerformancePicker } from '../../components/admin/EventPerformancePicker';
import { FilterBar, type FilterChip } from '../../components/admin/FilterBar';
import { StatusBadge } from '../../components/admin/StatusBadge';
import type { BadgeTone } from '../../components/admin/statusTones';
import { useToast } from '../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import './orders/AdminOrders.css';
import { notificationChannelLabel, notificationTypeLabel } from '../../features/format/adminLabels';

const PAGE_SIZE = 50;
const statuses: NotificationStatus[] = ['FAILED', 'PENDING', 'SENT', 'SKIPPED'];
const types = [
  'PAYMENT_SUCCEEDED',
  'ORDER_REFUNDED',
  'EVENT_CANCELLED',
  'EVENT_POSTPONED',
  'CONCERT_REMINDER',
  'REFUND_REQUEST_RECEIVED',
  'REFUND_REQUEST_APPROVED',
  'REFUND_REQUEST_REJECTED',
  'TICKET_TRANSFER_OFFERED',
];

type MessageGroup = {
  key: string;
  subject: string;
  eventType: string;
  createdAt: string;
  items: NotificationItem[];
};

/** The same message sent on several channels shares subject, reference and minute. */
function groupMessages(items: NotificationItem[]): MessageGroup[] {
  const groups = new Map<string, MessageGroup>();
  for (const item of items) {
    const key = [
      item.subject,
      item.referenceId ?? '',
      item.eventType,
      item.createdAt.slice(0, 16),
    ].join('|');
    const group = groups.get(key);
    if (group) group.items.push(item);
    else
      groups.set(key, {
        key,
        subject: item.subject,
        eventType: item.eventType,
        createdAt: item.createdAt,
        items: [item],
      });
  }
  return [...groups.values()];
}

const statusTone = (status: string): BadgeTone =>
  status === 'FAILED'
    ? 'danger'
    : status === 'SENT'
      ? 'success'
      : status === 'PENDING'
        ? 'warning'
        : 'neutral';

const retryable = (item: NotificationItem) => item.channel === 'EMAIL' && item.status === 'FAILED';

/** Notifications grouped by message, with failed emails retried one row at a time or by selection. */
export function AdminNotificationsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Page<NotificationItem> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [retrying, setRetrying] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderTarget, setReminderTarget] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setFailed(false);
    getAdminNotifications(page, PAGE_SIZE, controller.signal, {
      status: (status || undefined) as NotificationStatus | undefined,
      type: type || undefined,
      referenceId: referenceId || undefined,
    })
      .then((loaded) => {
        if (!controller.signal.aborted) setResult(loaded);
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceled(error)) setFailed(true);
      });
    return () => controller.abort();
  }, [status, type, referenceId, page, attempt]);

  const groups = useMemo(() => groupMessages(result?.content ?? []), [result]);
  const reload = useCallback(() => {
    setSelected(new Set());
    setAttempt((value) => value + 1);
  }, []);
  const filtered = Boolean(status || type || referenceId);
  const clearAll = () => {
    setStatus('');
    setType('');
    setReferenceId('');
    setPage(0);
  };

  async function retryItems(items: NotificationItem[]) {
    if (retrying || !items.length) return;
    setRetrying(true);
    let done = 0;
    for (const item of items) {
      try {
        await retryAdminNotification(item.id);
        done += 1;
      } catch {
        // Reported once below with the count that went through.
      }
    }
    setRetrying(false);
    if (done === items.length) toast.success(t('admin-orders:retryQueued', { count: done }));
    else toast.error(t('admin-orders:retryPartial', { done, total: items.length }));
    reload();
  }

  async function sendReminder() {
    if (!reminderTarget || sending) return;
    setSending(true);
    try {
      const sent = await sendAdminConcertReminder(reminderTarget);
      toast.success(t('admin-orders:reminderSent', { count: sent.data.recipients }));
      setReminderOpen(false);
      setReminderTarget('');
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('admin-orders:reminderFailed'));
    } finally {
      setSending(false);
    }
  }

  const selectedItems = groups
    .filter((group) => selected.has(group.key))
    .flatMap((group) => group.items.filter(retryable));
  const allFailed = groups.filter((group) => group.items.some(retryable));

  const chips: FilterChip[] = [
    status && {
      key: 'status',
      label: t(`admin-orders:notifStatus_${status}`),
      onRemove: () => setStatus(''),
    },
    type && { key: 'type', label: notificationTypeLabel(type), onRemove: () => setType('') },
    referenceId && {
      key: 'event',
      label: t('admin-orders:chipPerformance'),
      onRemove: () => setReferenceId(''),
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));

  const columns: DataTableColumn<MessageGroup>[] = [
    {
      key: 'select',
      header: t('admin-orders:colSelect'),
      hideHeader: true,
      interactive: true,
      cell: (group) =>
        group.items.some(retryable) ? (
          <input
            type="checkbox"
            checked={selected.has(group.key)}
            aria-label={t('admin-orders:selectMessage', { subject: group.subject })}
            onChange={(event) =>
              setSelected((current) => {
                const next = new Set(current);
                if (event.target.checked) next.add(group.key);
                else next.delete(group.key);
                return next;
              })
            }
          />
        ) : null,
    },
    {
      key: 'message',
      header: t('admin-orders:colMessage'),
      cell: (group) => (
        <>
          <strong className="admin-table-primary">{group.subject}</strong>
          <span className="admin-table-secondary">{notificationTypeLabel(group.eventType)}</span>
        </>
      ),
    },
    {
      key: 'channels',
      header: t('admin-orders:colChannels'),
      cell: (group) => (
        <span className="admin-channel-list">
          {group.items.map((item) => (
            <span key={item.id} className="admin-channel">
              {item.channel === 'EMAIL' ? (
                <Mail size={15} aria-hidden="true" />
              ) : (
                <Bell size={15} aria-hidden="true" />
              )}
              <span>{notificationChannelLabel(item.channel)}</span>
              <StatusBadge tone={statusTone(item.status)}>
                {t(`admin-orders:notifStatus_${item.status}`)}
              </StatusBadge>
            </span>
          ))}
        </span>
      ),
    },
    {
      key: 'when',
      header: t('admin-orders:colCreated'),
      cell: (group) => formatAdminDateTime(group.createdAt),
    },
    {
      key: 'actions',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (group) => {
        const failedItems = group.items.filter(retryable);
        const error = failedItems.find((item) => item.lastError)?.lastError;
        return (
          <>
            {error ? <span className="admin-table-secondary">{error}</span> : null}
            {failedItems.length ? (
              <button
                type="button"
                className="admin-secondary-action ops-compact"
                disabled={retrying}
                onClick={() => void retryItems(failedItems)}
              >
                <RotateCw size={14} aria-hidden="true" />
                {t('admin-orders:retryFailed')}
              </button>
            ) : null}
          </>
        );
      },
    },
  ];

  const pages = result ? Math.max(1, result.totalPages) : 1;

  return (
    <>
      <AdminPageHeader
        title={t('admin-orders:notifTitle')}
        description={t('admin-orders:notifDescription')}
        actions={
          <>
            {allFailed.length ? (
              <button
                type="button"
                className="admin-secondary-action"
                disabled={retrying || selectedItems.length === 0}
                onClick={() => void retryItems(selectedItems)}
              >
                <RotateCw size={16} aria-hidden="true" />
                {t('admin-orders:retrySelected', { count: selectedItems.length })}
              </button>
            ) : null}
            <button
              type="button"
              className="admin-primary-action"
              onClick={() => setReminderOpen(true)}
            >
              <Send size={16} aria-hidden="true" />
              {t('admin-orders:sendReminder')}
            </button>
          </>
        }
      />
      <FilterBar chips={chips} onClearAll={clearAll}>
        <div className="ops-field ops-field-select">
          <WorkspaceSelect
            label={t('admin-orders:filterStatus')}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(0);
            }}
            options={[
              { value: '', label: t('admin-orders:allStatuses') },
              ...statuses.map((value) => ({
                value,
                label: t(`admin-orders:notifStatus_${value}`),
              })),
            ]}
          />
        </div>
        <div className="ops-field ops-field-select">
          <WorkspaceSelect
            label={t('admin-orders:filterType')}
            value={type}
            onChange={(value) => {
              setType(value);
              setPage(0);
            }}
            options={[
              { value: '', label: t('admin-orders:allTypes') },
              ...types.map((value) => ({ value, label: notificationTypeLabel(value) })),
            ]}
          />
        </div>
        <EventPerformancePicker
          scope="admin"
          value={referenceId}
          onChange={(value) => {
            setReferenceId(value);
            setPage(0);
          }}
        />
      </FilterBar>
      {failed ? (
        <div className="admin-notice error" role="alert">
          {t('admin-orders:notifLoadFailed')}{' '}
          <button type="button" className="admin-secondary-action ops-compact" onClick={reload}>
            {t('admin-orders:retry')}
          </button>
        </div>
      ) : (
        <>
          <DataTable<MessageGroup>
            caption={t('admin-orders:notifTitle')}
            columns={columns}
            rows={groups}
            rowKey={(group) => group.key}
            loading={!result}
            filtered={filtered}
            empty={<p>{t('admin-orders:notifEmpty')}</p>}
            onClearFilters={clearAll}
          />
          {result && pages > 1 ? (
            <nav className="adm-pagination" aria-label={t('admin-orders:notifPages')}>
              <span>{t('admin-orders:notifPage', { page: page + 1, total: pages })}</span>
              <div>
                <button
                  type="button"
                  className="admin-secondary-action ops-compact"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  {t('admin-orders:previous')}
                </button>
                <button
                  type="button"
                  className="admin-secondary-action ops-compact"
                  disabled={page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  {t('admin-orders:next')}
                </button>
              </div>
            </nav>
          ) : null}
        </>
      )}
      {reminderOpen ? (
        <AdminConfirmDialog
          title={t('admin-orders:reminderTitle')}
          description={t('admin-orders:reminderBody')}
          confirmLabel={t('admin-orders:reminderConfirm')}
          destructive={false}
          loading={sending}
          confirmDisabled={!reminderTarget}
          onConfirm={() => void sendReminder()}
          onClose={() => setReminderOpen(false)}
        >
          <EventPerformancePicker
            scope="admin"
            required
            value={reminderTarget}
            onChange={setReminderTarget}
          />
        </AdminConfirmDialog>
      ) : null}
    </>
  );
}
