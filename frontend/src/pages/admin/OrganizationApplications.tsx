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
  const [showHandled, setShowHandled] = useState(false);
  const waiting = applications.filter((item) => !item.organizationId).length;
  const needsFollowUp = (item: OrganizerApplication) =>
    !item.organizationId || item.activationPending;
  const handled = applications.length - applications.filter(needsFollowUp).length;
  const visible = (showHandled ? applications : applications.filter(needsFollowUp))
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
    <section className="admin-org-card" aria-labelledby="partner-applications">
      <header className="admin-org-card-header">
        <h2 id="partner-applications">
          {t('shared:partnerApplications')}
          {!loading ? (
            <span
              className="ops-count"
              aria-label={t('admin:org_waitingCount', { count: waiting })}
            >
              {waiting}
            </span>
          ) : null}
        </h2>
        {handled > 0 ? (
          <label className="admin-org-toggle">
            <input
              type="checkbox"
              checked={showHandled}
              onChange={(event) => setShowHandled(event.target.checked)}
            />
            {t('admin:org_showHandled', { count: handled })}
          </label>
        ) : null}
      </header>
      {loading ? <p role="status">{t('admin:adminOrganizationsPage_dangTaiToChuc')}</p> : null}
      {!loading && !visible.length ? (
        <p className="admin-org-empty">
          {t(applications.length ? 'admin:org_noWaiting' : 'shared:partnerNoApplications')}
        </p>
      ) : null}
      {visible.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">{t('shared:partnerOrganization')}</th>
                <th scope="col">{t('shared:partnerManager')}</th>
                <th scope="col">{t('shared:partnerFirstEvent')}</th>
                <th scope="col">{t('shared:releaseState')}</th>
                <th scope="col" className="admin-org-actions">
                  <span className="sr-only">{t('shared:partnerActions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <td className="admin-table-primary">{item.organizationName}</td>
                  <td>
                    {item.managerName}
                    <span className="admin-table-secondary">{item.email}</span>
                  </td>
                  <td>{item.firstEvent}</td>
                  <td>
                    <span
                      className={`status-badge ${item.organizationId ? 'badge-success' : 'badge-warning'}`}
                    >
                      {t(
                        item.organizationId ? 'shared:partnerApproved' : 'shared:release_SUBMITTED',
                      )}
                    </span>
                  </td>
                  <td className="admin-org-actions">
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
