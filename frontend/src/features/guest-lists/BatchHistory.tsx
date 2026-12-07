import { RefreshCw, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BatchLog } from '../../api/admin';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { Button, Callout, Card, DataTable, Field } from '../../components/ui';
import { translate } from '../../i18n';
import { BatchStatus } from './BatchStatus';
import { dateTime, duration, sourceLabel, sources, statuses } from './batchLabels';
import type { useBatchLogs } from './useBatchLogs';

/** Filterable, paged history of the guest-list batches of one performance. */
export function BatchHistory({
  history,
  openDetail,
}: {
  history: ReturnType<typeof useBatchLogs>;
  openDetail: (log: BatchLog) => void;
}) {
  useTranslation();
  const {
    logs,
    loadingLogs,
    logsError,
    logsNotFound,
    page,
    statusFilter,
    sourceFilter,
    loadLogs,
    updateFilters,
    clearFilters,
  } = history;
  const filtered = Boolean(statusFilter || sourceFilter);
  return (
    <Card
      title={translate('batchImport')}
      headingLevel={3}
      className="guest-log-card"
      action={
        <Button
          size="sm"
          icon={<RefreshCw aria-hidden size={16} />}
          onClick={() => void loadLogs()}
          disabled={loadingLogs}
        >
          {translate('admin:adminGuestImportsPage_lamMoi')}
        </Button>
      }
    >
      <div className="guest-filters">
        <Field label={translate('admin:adminGuestImportsPage_trangThai')}>
          <WorkspaceSelect
            label={translate('admin:adminGuestImportsPage_trangThai')}
            value={statusFilter}
            options={statuses}
            onChange={(status) => updateFilters({ status })}
          />
        </Field>
        <Field label={translate('admin:adminGuestImportsPage_nguon')}>
          <WorkspaceSelect
            label={translate('admin:adminGuestImportsPage_nguon')}
            value={sourceFilter}
            options={sources}
            onChange={(source) => updateFilters({ source })}
          />
        </Field>
        <Button
          size="sm"
          icon={<RotateCcw aria-hidden size={15} />}
          onClick={clearFilters}
          disabled={!filtered && page === 0}
        >
          {translate('admin:adminGuestImportsPage_xoaBoLoc')}
        </Button>
      </div>
      {logsNotFound ? (
        <Callout
          tone="info"
          role="status"
          title={translate('event-content:guestsNotAvailableTitle')}
          description={translate('event-content:guestsNotAvailableBody')}
        />
      ) : null}
      {logsError ? <Callout tone="danger" role="alert" title={logsError} /> : null}
      <DataTable
        caption={translate('batchImport')}
        loading={loadingLogs}
        filtered={filtered}
        onClearFilters={clearFilters}
        rows={logs?.content ?? []}
        rowKey={(log) => log.id}
        empty={
          <>
            <p>
              <strong>{translate('admin:adminGuestImportsPage_chuaCoBatchPhuHop')}</strong>
            </p>
            <p>{translate('admin:adminGuestImportsPage_thayDoiBoLocHoacTaiLen')}</p>
          </>
        }
        pagination={
          logs
            ? {
                page: logs.number,
                size: logs.size,
                total: logs.totalElements,
                onPageChange: (next) => updateFilters({ page: String(next) }),
              }
            : undefined
        }
        columns={[
          {
            key: 'file',
            header: translate('file'),
            cell: (log) => log.fileName ?? translate('admin:adminGuestImportsPage_khongCoTenFile'),
          },
          {
            key: 'source',
            header: translate('admin:adminGuestImportsPage_nguon'),
            cell: (log) => sourceLabel(log.source),
          },
          {
            key: 'result',
            header: translate('admin:adminGuestImportsPage_ketQua'),
            cell: (log) => (
              <span className="guest-log-result">
                <BatchStatus status={log.status} />
                <small>
                  {log.successRows} {translate('admin:adminGuestImportsPage_thanhCong_2')}{' '}
                  {log.errorRows} {translate('admin:adminGuestImportsPage_loi')}
                </small>
              </span>
            ),
          },
          {
            key: 'started',
            header: translate('admin:adminGuestImportsPage_batDau'),
            cell: (log) => (
              <span className="guest-log-result">
                {dateTime.format(new Date(log.startedAt))}
                <small>{duration(log)}</small>
              </span>
            ),
          },
          {
            key: 'actions',
            header: translate('admin:adminGuestImportsPage_thaoTac'),
            hideHeader: true,
            interactive: true,
            align: 'end',
            cell: (log) => (
              <Button
                size="sm"
                aria-label={translate('admin:adminGuestImportsPage_xemChiTiet', {
                  arg1: log.fileName ?? translate('admin:adminGuestImportsPage_khongCoTenFile'),
                })}
                onClick={() => openDetail(log)}
              >
                {translate('admin:adminGuestImportsPage_xemChiTiet_2')}
              </Button>
            ),
          },
        ]}
      />
    </Card>
  );
}
