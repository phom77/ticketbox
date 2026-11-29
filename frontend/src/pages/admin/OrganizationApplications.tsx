import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  approveOrganizerApplication,
  resendOrganizerActivation,
  type OrganizerApplication,
} from '../../api/organizations';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { useToast } from '../../components/feedback/toast-context';

/** The queue of organizer applications waiting for approval, with its count. */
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
  const waiting = applications.filter((item) => !item.organizationId).length;

  async function run(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(success);
      onChanged();
    } catch (failure) {
      toast.error(
        failure instanceof Error
          ? failure.message
          : t('admin:adminOrganizationsPage_khongTheLuuThayDoi'),
      );
    } finally {
      setBusy(false);
      setApproving(null);
    }
  }

  return (
    <section className="organization-panel" aria-labelledby="partner-applications">
      <h2 id="partner-applications">
        {t('shared:partnerApplications')}
        {!loading ? <span className="ops-count">{waiting}</span> : null}
      </h2>
      {loading ? <p role="status">{t('admin:adminOrganizationsPage_dangTaiToChuc')}</p> : null}
      {!loading && !applications.length ? (
        <section className="ops-empty">
          <p>{t('shared:partnerNoApplications')}</p>
        </section>
      ) : null}
      {applications.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t('shared:partnerOrganization')}</th>
                <th>{t('shared:partnerManager')}</th>
                <th>{t('shared:partnerFirstEvent')}</th>
                <th>{t('shared:releaseState')}</th>
                <th>
                  <span className="sr-only">{t('shared:partnerActions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {applications.map((item) => (
                <tr key={item.id}>
                  <td className="admin-table-primary">{item.organizationName}</td>
                  <td>
                    {item.managerName}
                    <span className="admin-table-secondary">{item.email}</span>
                  </td>
                  <td>{item.firstEvent}</td>
                  <td>
                    {t(item.organizationId ? 'shared:partnerApproved' : 'shared:release_SUBMITTED')}
                  </td>
                  <td>
                    {item.organizationId ? (
                      item.activationPending ? (
                        <button
                          type="button"
                          className="admin-secondary-action ops-compact"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => resendOrganizerActivation(item.id).then(() => undefined),
                              t('shared:partnerInviteQueued'),
                            )
                          }
                        >
                          {t('shared:partnerResend')}
                        </button>
                      ) : null
                    ) : (
                      <button
                        type="button"
                        className="admin-primary-action ops-compact"
                        disabled={busy}
                        onClick={() => setApproving(item)}
                      >
                        {t('admin:adminOrganizationsPage_duyetToChuc')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {approving ? (
        <AdminConfirmDialog
          title={t('admin:ops_approveOrgTitle')}
          description={t('admin:ops_approveOrgBody', {
            name: approving.organizationName,
            email: approving.email,
          })}
          confirmLabel={t('admin:adminOrganizationsPage_duyetToChuc')}
          destructive={false}
          loading={busy}
          onConfirm={() =>
            void run(
              () => approveOrganizerApplication(approving.id).then(() => undefined),
              t('shared:partnerInviteQueued'),
            )
          }
          onClose={() => setApproving(null)}
        />
      ) : null}
    </section>
  );
}
