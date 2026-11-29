import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getSystemStatus,
  type CheckState,
  type SystemCheck,
  type SystemStatusService,
} from '../../../api/businessSettings';
import { DataTable, type DataTableColumn } from '../../../components/admin/DataTable';
import { StatusBadge } from '../../../components/admin/StatusBadge';
import '../platform/platform.css';

const services: SystemStatusService[] = ['identity', 'catalog', 'notification', 'payment'];
const knownChecks = [
  'PASSWORD_RESET',
  'LOGO_STORAGE',
  'POSTER_STORAGE',
  'ARTIST_BIO_AI',
  'EMAIL_DELIVERY',
  'PAYMENT_PROVIDER_MOCK',
  'PAYMENT_PROVIDER_MOMO',
  'PAYMENT_PROVIDER_VNPAY',
  'PAYMENT_SERVICE',
];
const tones: Record<CheckState, 'success' | 'warning' | 'danger'> = {
  OK: 'success',
  NOT_CONFIGURED: 'warning',
  DEGRADED: 'danger',
};

type Row = {
  id: string;
  code: string;
  state: CheckState;
  service: SystemStatusService;
  unreachable?: boolean;
};

/** Plain-language checks: what each one affects and what to do when it is not working. */
export function SystemStatusTab() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[] | undefined>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all(
      services.map((service) =>
        getSystemStatus(service, controller.signal).then(
          (status): Row[] =>
            status.checks.map((check: SystemCheck) => ({
              id: `${service}:${check.code}`,
              code: check.code,
              state: check.state,
              service,
            })),
          (): Row[] => [
            {
              id: `${service}:unreachable`,
              code: 'UNREACHABLE',
              state: 'DEGRADED',
              service,
              unreachable: true,
            },
          ],
        ),
      ),
    ).then((groups) => {
      if (!controller.signal.aborted) setRows(groups.flat());
    });
    return () => controller.abort();
  }, [attempt]);

  const columns: DataTableColumn<Row>[] = [
    {
      key: 'check',
      header: t('admin-platform:status_colCheck'),
      cell: (row) => (
        <strong>
          {row.unreachable
            ? t(`admin-platform:status_service_${row.service}`)
            : t(
                `admin-platform:status_${knownChecks.includes(row.code) ? row.code : 'OTHER'}_label`,
              )}
        </strong>
      ),
    },
    {
      key: 'state',
      header: t('admin-platform:status_colState'),
      cell: (row) => (
        <StatusBadge tone={tones[row.state] ?? 'neutral'}>
          {t(`admin-platform:status_state_${row.state}`, {
            defaultValue: t('admin-platform:status_state_unknown'),
          })}
        </StatusBadge>
      ),
    },
    {
      key: 'affects',
      header: t('admin-platform:status_colAffects'),
      cell: (row) =>
        row.unreachable
          ? t('admin-platform:status_unreachable_affects')
          : t(
              `admin-platform:status_${knownChecks.includes(row.code) ? row.code : 'OTHER'}_affects`,
            ),
    },
    {
      key: 'todo',
      header: t('admin-platform:status_colAction'),
      cell: (row) =>
        row.state === 'OK'
          ? t('admin-platform:status_nothing')
          : row.unreachable
            ? t('admin-platform:status_unreachable_action')
            : t(
                `admin-platform:status_${knownChecks.includes(row.code) ? row.code : 'OTHER'}_action`,
              ),
    },
  ];

  return (
    <>
      <div className="platform-facts-head">
        <p className="platform-note">{t('admin-platform:status_intro')}</p>
        <button
          type="button"
          className="admin-secondary-action"
          onClick={() => {
            setRows(undefined);
            setAttempt((value) => value + 1);
          }}
        >
          {t('admin-platform:status_recheck')}
        </button>
      </div>
      <DataTable
        caption={t('admin-platform:tab_status')}
        columns={columns}
        rows={rows ?? []}
        rowKey={(row) => row.id}
        loading={!rows}
      />
    </>
  );
}
