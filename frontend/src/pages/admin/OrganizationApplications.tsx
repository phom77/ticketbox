import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  approveOrganizerApplication,
  resendOrganizerActivation,
  type OrganizerApplication,
} from '../../api/organizations';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { useToast } from '../../components/feedback/toast-context';

/** Organizer applications: approve the ones waiting, resend invitations that were not yet used. */
export function OrganizationApplications({
  applications,
  loading,
  onChanged,
}: {
  applications: OrganizerApplication[];
  loading: boolean;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState<OrganizerApplication | null>(null);
  const rows = applications
    .slice()
    .sort((a, b) => Number(!!a.organizationId) - Number(!!b.organizationId));

  async function run(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(success);
      onChanged();
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : t('admin-platform:orgs_actionError'),
      );
    } finally {
      setBusy(false);
      setApproving(null);
    }
  }

  const columns: DataTableColumn<OrganizerApplication>[] = [
    {
      key: 'organization',
      header: t('admin-platform:app_colOrganization'),
      cell: (row) => <strong>{row.organizationName}</strong>,
    },
    {
      key: 'manager',
      header: t('admin-platform:app_colManager'),
      cell: (row) => (
        <>
          {row.managerName}
          <span className="platform-secondary">{row.email}</span>
        </>
      ),
    },
    {
      key: 'firstEvent',
      header: t('admin-platform:app_colFirstEvent'),
      cell: (row) => row.firstEvent,
    },
    {
      key: 'status',
      header: t('admin-platform:app_colStatus'),
      cell: (row) =>
        !row.organizationId ? (
          <StatusBadge tone="warning">{t('admin-platform:app_waiting')}</StatusBadge>
        ) : row.activationPending ? (
          <StatusBadge tone="info">{t('admin-platform:app_invited')}</StatusBadge>
        ) : (
          <StatusBadge tone="success">{t('admin-platform:app_approved')}</StatusBadge>
        ),
    },
    {
      key: 'actions',
      header: t('admin-platform:app_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (row) =>
        !row.organizationId ? (
          <button
            type="button"
            className="admin-primary-action ops-compact"
            disabled={busy}
            onClick={() => setApproving(row)}
          >
            {t('admin-platform:app_approve')}
          </button>
        ) : row.activationPending ? (
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            disabled={busy}
            onClick={() =>
              void run(
                () => resendOrganizerActivation(row.id).then(() => undefined),
                t('admin-platform:app_inviteQueued'),
              )
            }
          >
            {t('admin-platform:app_resend')}
          </button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        caption={t('admin-platform:orgs_tabApplications')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        empty={<p>{t('admin-platform:app_empty')}</p>}
      />
      {approving ? (
        <AdminConfirmDialog
          title={t('admin-platform:app_approveTitle')}
          description={t('admin-platform:app_approveBody', {
            name: approving.organizationName,
            email: approving.email,
          })}
          confirmLabel={t('admin-platform:app_approve')}
          cancelLabel={t('admin-platform:cancel')}
          destructive={false}
          loading={busy}
          onConfirm={() =>
            void run(
              () => approveOrganizerApplication(approving.id).then(() => undefined),
              t('admin-platform:app_inviteQueued'),
            )
          }
          onClose={() => setApproving(null)}
        />
      ) : null}
    </>
  );
}
