import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Mail, RotateCw, Send } from 'lucide-react';
import {
  getAdminNotifications,
  retryAdminNotification,
  sendAdminConcertReminder,
} from '../../api/admin';
import { isRequestCanceled } from '../../api/client';
import type { Page as ResultPage } from '../../api/concerts';
import type { NotificationItem, NotificationStatus } from '../../api/notifications';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { EventPerformancePicker } from '../../components/admin/EventPerformancePicker';
import {
  Badge,
  BulkActionBar,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FilterBar,
  Page,
  PageHeader,
  type BadgeTone,
  type DataTableColumn,
  type FilterChip,
} from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import './adminNotifications.css';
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
  const [result, setResult] = useState<ResultPage<NotificationItem> | null>(null);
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
    setSelected(new Set());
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
      key: 'message',
      header: t('admin-orders:colMessage'),
      cell: (group) => (
        <>
          <span className="adm-notif-message">
            <strong>{group.subject}</strong>
            <span className="adm-notif-meta">{notificationTypeLabel(group.eventType)}</span>
          </span>
        </>
      ),
    },
    {
      key: 'channels',
      header: t('admin-orders:colChannels'),
      cell: (group) => (
        <span className="adm-channel-list">
          {group.items.map((item) => (
            <span key={item.id} className="adm-channel">
              {item.channel === 'EMAIL' ? (
                <Mail size={15} aria-hidden="true" />
              ) : (
                <Bell size={15} aria-hidden="true" />
              )}
              <span>{notificationChannelLabel(item.channel)}</span>
              <Badge tone={statusTone(item.status)}>
                {t(`admin-orders:notifStatus_${item.status}`)}
              </Badge>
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
            {error ? <span className="adm-notif-meta">{error}</span> : null}
            {failedItems.length ? (
              <Button
                size="sm"
                disabled={retrying}
                icon={<RotateCw size={14} aria-hidden="true" />}
                onClick={() => void retryItems(failedItems)}
              >
                {t('admin-orders:retryFailed')}
              </Button>
            ) : null}
          </>
        );
      },
    },
  ];

  return (
    <Page>
      <PageHeader
        title={t('admin-orders:notifTitle')}
        description={t('admin-orders:notifDescription')}
        actions={
          <Button
            variant="primary"
            icon={<Send size={16} aria-hidden="true" />}
            onClick={() => setReminderOpen(true)}
          >
            {t('admin-orders:sendReminder')}
          </Button>
        }
      />
      <FilterBar chips={chips} onClearAll={clearAll}>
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
        <div role="alert">
          <EmptyState
            title={t('admin-orders:notifLoadFailed')}
            action={
              <Button size="sm" onClick={reload}>
                {t('admin-orders:retry')}
              </Button>
            }
          />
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
            selection={{
              selected,
              onChange: setSelected,
              rowLabel: (group) => group.subject,
              isSelectable: (group) => group.items.some(retryable),
            }}
            pagination={
              result
                ? {
                    page: result.number ?? page,
                    size: result.size || PAGE_SIZE,
                    total: result.totalElements ?? result.content.length,
                    onPageChange: setPage,
                  }
                : undefined
            }
          />
          <BulkActionBar count={selected.size} onClear={() => setSelected(new Set())}>
            <Button
              variant="primary"
              loading={retrying}
              disabled={selectedItems.length === 0}
              icon={<RotateCw size={16} aria-hidden="true" />}
              onClick={() => void retryItems(selectedItems)}
            >
              {t('admin-orders:retrySelected', { count: selectedItems.length })}
            </Button>
          </BulkActionBar>
        </>
      )}
      {reminderOpen ? (
        <ConfirmDialog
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
        </ConfirmDialog>
      ) : null}
    </Page>
  );
}
