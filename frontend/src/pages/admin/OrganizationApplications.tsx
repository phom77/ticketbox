import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  approveOrganizerApplication,
  resendOrganizerActivation,
  type OrganizerApplication,
} from '../../api/organizations';
import { Badge, Button, ConfirmDialog, DataTable, type DataTableColumn } from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import '../../features/workspace/adminDashboardEvents.css';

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
          <span className="adm-muted adm-block">{row.email}</span>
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
          <Badge tone="warning">{t('admin-platform:app_waiting')}</Badge>
        ) : row.activationPending ? (
          <Badge tone="info">{t('admin-platform:app_invited')}</Badge>
        ) : (
          <Badge tone="success">{t('admin-platform:app_approved')}</Badge>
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
          <Button variant="primary" size="sm" disabled={busy} onClick={() => setApproving(row)}>
            {t('admin-platform:app_approve')}
          </Button>
        ) : row.activationPending ? (
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(
                () => resendOrganizerActivation(row.id).then(() => undefined),
                t('admin-platform:app_inviteQueued'),
              )
            }
          >
            {t('admin-platform:app_resend')}
          </Button>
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
        <ConfirmDialog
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
