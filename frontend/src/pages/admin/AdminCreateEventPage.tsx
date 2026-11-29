import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { getApprovedOrganizations, type ApprovedOrganization } from '../../api/organizations';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminSection } from '../../components/admin/AdminSection';
import { SearchableWorkspaceSelect } from '../../components/SearchableWorkspaceSelect';
import './adminEvents.css';

const houseOrganizationName = 'ticketbox';

/** Start an event for an organization: the admin continues in the organizer wizard in support mode. */
export function AdminCreateEventPage() {
  const { t } = useTranslation('admin-events');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requested = params.get('organization') ?? '';
  const [state, setState] = useState<{ data?: ApprovedOrganization[]; error?: boolean }>();
  const [retry, setRetry] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void getApprovedOrganizations(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ error: true });
      });
    return () => controller.abort();
  }, [retry]);

  const organizations = state?.data;
  const selected = choice ?? (organizations?.some(({ id }) => id === requested) ? requested : '');
  const house = organizations?.find(
    ({ name }) => name.trim().toLocaleLowerCase() === houseOrganizationName,
  );

  return (
    <div className="admin-create-event">
      <AdminPageHeader
        title={t('admin-events:create_title')}
        description={t('admin-events:create_description')}
      />
      <AdminSection title={t('admin-events:create_supportTitle')}>
        <p className="adm-muted">{t('admin-events:create_supportBody')}</p>
      </AdminSection>
      {!state && (
        <p className="adm-muted" role="status">
          {t('admin-events:state_loading')}
        </p>
      )}
      {state?.error && (
        <AdminSection>
          <div className="adm-inline-error">
            <p role="alert">{t('admin-events:create_error')}</p>
            <button
              type="button"
              className="admin-secondary-action"
              onClick={() => {
                setState(undefined);
                setRetry((value) => value + 1);
              }}
            >
              {t('admin-events:state_retry')}
            </button>
          </div>
        </AdminSection>
      )}
      {organizations && !organizations.length && (
        <AdminSection title={t('admin-events:create_noOrganizationsTitle')}>
          <p role="status">{t('admin-events:create_noOrganizations')}</p>
          <Link className="admin-primary-action" to="/admin/organizations">
            {t('admin-events:create_goToOrganizations')}
          </Link>
        </AdminSection>
      )}
      {organizations && organizations.length > 0 && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (selected)
              navigate('/organizer/events/new?' + new URLSearchParams({ organization: selected }));
          }}
        >
          <AdminSection title={t('admin-events:create_pickTitle')}>
            <div className="admin-field">
              <span>{t('admin-events:create_organization')}</span>
              <SearchableWorkspaceSelect
                label={t('admin-events:create_organization')}
                searchLabel={t('admin-events:create_search')}
                noMatchLabel={t('admin-events:create_noMatch')}
                placeholder={t('admin-events:create_placeholder')}
                value={selected}
                options={organizations.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={setChoice}
                required
              />
            </div>
            <p className="admin-create-event-note">
              {house ? (
                <>
                  {t('admin-events:create_houseFound')}{' '}
                  {selected !== house.id && (
                    <button
                      type="button"
                      className="admin-secondary-action ops-compact"
                      onClick={() => setChoice(house.id)}
                    >
                      {t('admin-events:create_useHouse', { organization: house.name })}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {t('admin-events:create_houseMissing')}{' '}
                  <Link to="/admin/organizations">
                    {t('admin-events:create_goToOrganizations')}
                  </Link>
                </>
              )}
            </p>
            <div className="admin-page-actions">
              <button type="submit" className="admin-primary-action" disabled={!selected}>
                {t('admin-events:create_continue')}
                <ArrowRight aria-hidden size={17} />
              </button>
            </div>
          </AdminSection>
        </form>
      )}
    </div>
  );
}
