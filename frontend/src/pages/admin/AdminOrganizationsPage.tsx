import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  createPartnerLink,
  getApprovedOrganizations,
  getOrganizerApplications,
  type ApprovedOrganization,
  type OrganizerApplication,
} from '../../api/organizations';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { useToast } from '../../components/feedback/toast-context';
import { OrganizationApplications } from './OrganizationApplications';
import './AdminOrganizations.css';

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Applications waiting for approval, then a searchable directory of approved organizations. */
export function AdminOrganizationsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [organizations, setOrganizations] = useState<ApprovedOrganization[]>([]);
  const [applications, setApplications] = useState<OrganizerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      getApprovedOrganizations(controller.signal),
      getOrganizerApplications(controller.signal),
    ])
      .then(([nextOrganizations, nextApplications]) => {
        if (controller.signal.aborted) return;
        setOrganizations(nextOrganizations);
        setApplications(nextApplications);
        setError('');
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : t('admin:adminOrganizationsPage_khongTheTaiDanhSachToChuc'),
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision, t]);

  const matches = useMemo(() => {
    const term = normalize(query.trim());
    const sorted = [...organizations].sort((a, b) => a.name.localeCompare(b.name));
    return term ? sorted.filter((item) => normalize(item.name).includes(term)) : sorted;
  }, [organizations, query]);

  async function createLink() {
    if (busy) return;
    setBusy(true);
    try {
      const { token } = await createPartnerLink();
      setLink(new URL('/partner/apply#token=' + token, window.location.origin).href);
    } catch (failure) {
      toast.error(
        failure instanceof Error
          ? failure.message
          : t('admin:adminOrganizationsPage_khongTheLuuThayDoi'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AdminPageHeader
        title={t('shared:partnerOrganizations')}
        actions={
          <button
            type="button"
            className="admin-primary-action"
            disabled={busy}
            onClick={() => void createLink()}
          >
            {t('shared:partnerCreateLink')}
          </button>
        }
      />
      {error ? (
        <p role="alert" className="admin-notice error">
          {error}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => {
              setLoading(true);
              setRevision((value) => value + 1);
            }}
          >
            {t('admin:orderSupportSections_thuLai')}
          </button>
        </p>
      ) : null}
      {link ? (
        <div className="ops-toolbar">
          <label className="ops-field ops-field-grow">
            {t('shared:partnerPrivateLink')}
            <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <button
            type="button"
            className="admin-secondary-action"
            onClick={() =>
              void navigator.clipboard
                .writeText(link)
                .then(() => toast.success(t('shared:partnerLinkCopied')))
                .catch(() => toast.error(t('admin:ops_copyFailed')))
            }
          >
            {t('shared:partnerCopyLink')}
          </button>
        </div>
      ) : null}

      <OrganizationApplications
        applications={applications}
        loading={loading}
        onChanged={() => setRevision((value) => value + 1)}
      />

      <section className="organization-panel" aria-labelledby="approved-organizations">
        <h2 id="approved-organizations">
          {t('admin:adminOrganizationsPage_daDuyet')}
          {!loading ? <span className="ops-count">{organizations.length}</span> : null}
        </h2>
        <div className="ops-toolbar">
          <div className="ops-field ops-field-grow">
            <label className="ops-search">
              <Search aria-hidden="true" size={16} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('admin:ops_orgSearch')}
                placeholder={t('admin:ops_orgSearch')}
              />
            </label>
          </div>
        </div>
        {loading ? <p role="status">{t('admin:adminOrganizationsPage_dangTaiToChuc')}</p> : null}
        {!loading && !matches.length ? (
          <section className="ops-empty">
            <h2>{t(query ? 'admin:ops_orgNoMatch' : 'admin:ops_orgNone')}</h2>
          </section>
        ) : null}
        {matches.length ? (
          <ul className="admin-org-directory">
            {matches.map((item) => (
              <li key={item.id}>
                <Link className="admin-table-primary" to={`/admin/organizations/${item.id}`}>
                  {item.name}
                </Link>
                <Link
                  className="admin-secondary-action ops-compact"
                  to={'/admin/events/new?' + new URLSearchParams({ organization: item.id })}
                >
                  {t('shared:partnerCreateAssisted')}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </>
  );
}
