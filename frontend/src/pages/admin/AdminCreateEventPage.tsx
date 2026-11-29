import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { getApprovedOrganizations, type ApprovedOrganization } from '../../api/organizations';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { SearchableWorkspaceSelect } from '../../components/SearchableWorkspaceSelect';
import '../organizer/PerformanceWorkspace.css';
import './AdminCreateEventPage.css';

const houseOrganizationName = 'ticketbox';

/** Start an event for an organization: the admin continues in the organizer wizard in support mode. */
export function AdminCreateEventPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requested = params.get('organization') ?? '';
  const [state, setState] = useState<{ data?: ApprovedOrganization[]; error?: string }>();
  const [retry, setRetry] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void getApprovedOrganizations(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({ error: error instanceof Error ? error.message : '' });
      });
    return () => controller.abort();
  }, [retry]);

  const organizations = state?.data;
  const selected = choice ?? (organizations?.some(({ id }) => id === requested) ? requested : '');
  const house = organizations?.find(
    ({ name }) => name.trim().toLocaleLowerCase() === houseOrganizationName,
  );

  function start() {
    if (!selected) return;
    navigate('/organizer/events/new?' + new URLSearchParams({ organization: selected }));
  }

  return (
    <div className="admin-create-event">
      <AdminPageHeader
        title={t('admin:createEvent_title')}
        description={t('admin:createEvent_description')}
      />
      <section className="performance-section-card" aria-labelledby="create-event-support">
        <h3 id="create-event-support">{t('admin:createEvent_supportTitle')}</h3>
        <p>{t('admin:createEvent_supportBody')}</p>
      </section>
      {!state && <p role="status">{t('admin:createEvent_loading')}</p>}
      {state?.error !== undefined && (
        <section className="admin-empty-state">
          <p role="alert">{state.error || t('requestFailed')}</p>
          <button
            type="button"
            className="admin-secondary-action"
            onClick={() => {
              setState(undefined);
              setRetry((value) => value + 1);
            }}
          >
            {t('performances:refresh')}
          </button>
        </section>
      )}
      {organizations && !organizations.length && (
        <section className="admin-empty-state">
          <p role="status">{t('admin:createEvent_noOrganizations')}</p>
          <Link className="admin-secondary-action" to="/admin/organizations">
            {t('admin:createEvent_goToOrganizations')}
          </Link>
        </section>
      )}
      {organizations && organizations.length > 0 && (
        <form
          className="performance-section-card"
          onSubmit={(event) => {
            event.preventDefault();
            start();
          }}
        >
          <h3>{t('admin:createEvent_pickTitle')}</h3>
          <div className="admin-field">
            <span>{t('shared:partnerOrganization')}</span>
            <SearchableWorkspaceSelect
              label={t('shared:partnerOrganization')}
              searchLabel={t('shared:operationsOrganizationSearch')}
              noMatchLabel={t('shared:operationsOrganizationNoMatch')}
              placeholder={t('admin:adminOrganizationsPage_chonToChuc')}
              value={selected}
              options={organizations.map(({ id, name }) => ({ value: id, label: name }))}
              onChange={setChoice}
              required
            />
          </div>
          <p className="admin-create-event-note">
            {house ? (
              <>
                {t('admin:createEvent_houseFound')}{' '}
                {selected !== house.id && (
                  <button
                    type="button"
                    className="admin-secondary-action ops-compact"
                    onClick={() => setChoice(house.id)}
                  >
                    {t('admin:createEvent_useHouse', { organization: house.name })}
                  </button>
                )}
              </>
            ) : (
              <>
                {t('admin:createEvent_houseMissing')}{' '}
                <Link to="/admin/organizations">{t('admin:createEvent_goToOrganizations')}</Link>
              </>
            )}
          </p>
          <div className="admin-page-actions">
            <button type="submit" className="admin-primary-action" disabled={!selected}>
              {t('admin:createEvent_continue')}
              <ArrowRight aria-hidden size={17} />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
