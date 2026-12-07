import { useTranslation } from 'react-i18next';
import type { BatchLog, GuestListEntry } from '../../api/admin';
import { Button, Callout, DataTable, DescriptionList, Dialog } from '../../components/ui';
import { translate } from '../../i18n';
import { BatchStatus } from './BatchStatus';
import { dateTime, duration, isActiveBatch, sourceLabel } from './batchLabels';

export function BatchDetailDialog({
  log,
  guests,
  concertName,
  loading,
  showTechnicalDetails,
  onClose,
}: {
  log: BatchLog;
  guests: GuestListEntry[];
  concertName?: string;
  loading: boolean;
  showTechnicalDetails: boolean;
  onClose: () => void;
}) {
  useTranslation();
  const none = translate('admin:adminGuestImportsPage_khongCo');
  return (
    <Dialog
      title={log.fileName ?? translate('admin:adminGuestImportsPage_chiTietImport')}
      description={concertName ?? translate('admin:adminGuestImportsPage_concertKhongXacDinh')}
      size="lg"
      onClose={onClose}
      footer={<Button onClick={onClose}>{translate('admin:adminGuestImportsPage_dong')}</Button>}
    >
      <div className="guest-detail-body">
        {loading ? (
          <p role="status">{translate('admin:adminGuestImportsPage_dangTaiDuLieuMoiNhat')}</p>
        ) : null}
        <div className="guest-detail-lead">
          <BatchStatus status={log.status} />
          <span>{sourceLabel(log.source)}</span>
        </div>
        {isActiveBatch(log.status) ? (
          <Callout
            tone="info"
            role="status"
            title={
              log.status === 'PENDING'
                ? translate('admin:adminGuestImportsPage_dangChoScheduler')
                : translate('admin:adminGuestImportsPage_dangXuLy')
            }
          />
        ) : null}
        <DescriptionList
          columns={3}
          items={[
            { label: translate('admin:adminGuestImportsPage_tongDong'), value: log.totalRows },
            { label: translate('admin:adminGuestImportsPage_thanhCong'), value: log.successRows },
            { label: translate('admin:adminGuestImportsPage_loi_2'), value: log.errorRows },
            {
              label: translate('admin:adminGuestImportsPage_batDau'),
              value: dateTime.format(new Date(log.startedAt)),
            },
            {
              label: translate('admin:adminGuestImportsPage_hoanTat'),
              value: log.completedAt
                ? dateTime.format(new Date(log.completedAt))
                : translate('admin:adminGuestImportsPage_dangXuLy'),
            },
            { label: translate('admin:adminGuestImportsPage_thoiLuong'), value: duration(log) },
            {
              label: translate('checksum'),
              value: <code>{log.checksum ?? none}</code>,
              hidden: !showTechnicalDetails,
            },
            {
              label: translate('admin:adminGuestImportsPage_fileLuuTru'),
              value: <code>{log.filePath ?? none}</code>,
              hidden: !showTechnicalDetails,
            },
            {
              label: translate('admin:adminGuestImportsPage_baoCaoLoi'),
              value: <code>{log.errorReportPath ?? none}</code>,
              wide: true,
            },
          ]}
        />
        {log.errorDetail ? (
          <Callout
            tone="danger"
            title={translate('admin:adminGuestImportsPage_chiTietLoi')}
            description={log.errorDetail}
          />
        ) : null}
        <h3>
          {translate('admin:adminGuestImportsPage_danhSachKhachMoiCuaConcert')} · {guests.length}{' '}
          {translate('admin:adminGuestImportsPage_khach')}
        </h3>
        <DataTable
          caption={translate('admin:adminGuestImportsPage_danhSachKhachMoi')}
          rows={guests}
          rowKey={(guest) => guest.id}
          empty={
            <>
              <p>
                <strong>{translate('admin:adminGuestImportsPage_chuaCoKhachMoi')}</strong>
              </p>
              <p>{translate('admin:adminGuestImportsPage_batchCoTheDangXuLyHoac')}</p>
            </>
          }
          columns={[
            {
              key: 'guest',
              header: translate('admin:adminGuestImportsPage_khachMoi'),
              cell: (guest) => (
                <span className="guest-log-result">
                  {guest.fullName}
                  <small>{guest.phone}</small>
                </span>
              ),
            },
            {
              key: 'category',
              header: translate('admin:adminGuestImportsPage_hang'),
              cell: (guest) => guest.category ?? '—',
            },
            {
              key: 'sponsor',
              header: translate('sponsor'),
              cell: (guest) => guest.sponsorName ?? '—',
            },
            {
              key: 'status',
              header: translate('admin:adminGuestImportsPage_trangThai'),
              cell: (guest) =>
                guest.active
                  ? translate('admin:adminGuestImportsPage_hieuLuc')
                  : translate('admin:adminGuestImportsPage_daHuy'),
            },
            {
              key: 'checkin',
              header: translate('admin:adminGuestImportsPage_checkIn'),
              cell: (guest) =>
                guest.checkedInAt
                  ? dateTime.format(new Date(guest.checkedInAt))
                  : translate('admin:adminGuestImportsPage_chuaVao'),
            },
          ]}
        />
      </div>
    </Dialog>
  );
}
