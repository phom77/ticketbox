import { useTranslation } from 'react-i18next';
import type { BatchLog } from '../../api/admin';
import { Button, DescriptionList } from '../../components/ui';
import { translate } from '../../i18n';
import { BatchStatus } from './BatchStatus';
import { isActiveBatch, sourceLabel } from './batchLabels';

/** The most recent batch: status, counts and a way into its detail. */
export function BatchSnapshot({ log, onOpen }: { log: BatchLog; onOpen: () => void }) {
  useTranslation();
  return (
    <div className="guest-batch-card">
      <div className="guest-batch-heading">
        <BatchStatus status={log.status} />
        <span>{sourceLabel(log.source)}</span>
      </div>
      <h3>{log.fileName ?? translate('admin:adminGuestImportsPage_danhSachKhachMoi')}</h3>
      {isActiveBatch(log.status) ? (
        <p role="status">
          {log.status === 'PENDING'
            ? translate('admin:adminGuestImportsPage_dangChoScheduler')
            : translate('admin:adminGuestImportsPage_dangXuLy')}
        </p>
      ) : null}
      <DescriptionList
        columns={3}
        items={[
          { label: translate('admin:adminGuestImportsPage_tongDong'), value: log.totalRows },
          { label: translate('admin:adminGuestImportsPage_thanhCong'), value: log.successRows },
          { label: translate('admin:adminGuestImportsPage_loi_2'), value: log.errorRows },
        ]}
      />
      <div>
        <Button size="sm" onClick={onOpen}>
          {translate('admin:adminGuestImportsPage_xemChiTiet_2')}
        </Button>
      </div>
    </div>
  );
}
