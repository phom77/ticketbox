import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { getApprovedOrganizations, type ApprovedOrganization } from '../../api/organizations';
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  DataTable,
  EmptyState,
  FilterBar,
  Page,
  PageHeader,
  Stepper,
  Thumbnail,
  type DataTableColumn,
} from '../../components/ui';
import { formatAdminDate } from '../../features/format/adminDateTime';
import '../../features/workspace/adminDashboardEvents.css';
import './AdminCreateEventPage.css';

const houseOrganizationName = 'ticketbox';

/**
 * Start an event for an organization. Admins have no second event editor: they pick the
 * organization and continue in the organizer wizard under support access.
 */
export function AdminCreateEventPage() {
  const { t } = useTranslation('admin-events');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requested = params.get('organization') ?? '';
  const [state, setState] = useState<{ data?: ApprovedOrganization[]; error?: boolean }>();
  const [retry, setRetry] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const [search, setSearch] = useState('');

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
  const selectedOrganization = organizations?.find(({ id }) => id === selected);
  const house = organizations?.find(
    ({ name }) => name.trim().toLocaleLowerCase() === houseOrganizationName,
  );
  const query = search.trim().toLocaleLowerCase();
  const rows = useMemo(
    () =>
      (organizations ?? []).filter(
        ({ name }) => !query || name.toLocaleLowerCase().includes(query),
      ),
    [organizations, query],
  );

  const columns: DataTableColumn<ApprovedOrganization>[] = [
    {
      key: 'name',
      header: t('admin-events:create_colName'),
      cell: (row) => (
        <span className="adm-event-cell">
          <Thumbnail src={null} alt="" fallback={row.name} />
          <strong>{row.name}</strong>
        </span>
      ),
    },
    {
      key: 'status',
      header: t('admin-events:create_colStatus'),
      cell: (row) =>
        row.status === 'INACTIVE' ? (
          <span className="admin-create-event-status">
            <Badge tone="warning">{t('admin-events:create_inactive')}</Badge>
            <span className="adm-muted">{t('admin-events:create_inactiveWhy')}</span>
            <Link to={`/admin/organizations/${encodeURIComponent(row.id)}`}>
              {t('admin-events:create_inactiveAction')}
            </Link>
          </span>
        ) : row.status === 'ACTIVE' ? (
          <Badge tone="success" dot>
            {t('admin-events:create_active')}
          </Badge>
        ) : (
          '—'
        ),
    },
    {
      key: 'members',
      header: t('admin-events:create_colMembers'),
      numeric: true,
      cell: (row) => row.memberCount ?? '—',
    },
    {
      key: 'joined',
      header: t('admin-events:create_colJoined'),
      mono: true,
      cell: (row) => (row.createdAt ? formatAdminDate(row.createdAt) : '—'),
    },
    {
      key: 'actions',
      header: t('admin-events:create_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (row) =>
        row.id === selected ? (
          <Badge tone="info" dot>
            {t('admin-events:create_selected')}
          </Badge>
        ) : (
          <Button
            size="sm"
            aria-label={t('admin-events:create_choose', { organization: row.name })}
            onClick={() => setChoice(row.id)}
          >
            {t('admin-events:create_chooseShort')}
          </Button>
        ),
    },
  ];

  return (
    <Page>
      <PageHeader
        title={t('admin-events:create_title')}
        description={t('admin-events:create_description')}
      />
      <Stepper
        label={t('admin-events:create_steps')}
        current={selected ? 1 : 0}
        steps={[
          { key: 'organization', label: t('admin-events:create_stepOrganization') },
          { key: 'workspace', label: t('admin-events:create_stepWorkspace') },
        ]}
      />
      {state?.error ? (
        <div role="alert">
          <EmptyState
            title={t('admin-events:create_error')}
            action={
              <Button
                size="sm"
                onClick={() => {
                  setState(undefined);
                  setRetry((value) => value + 1);
                }}
              >
                {t('admin-events:state_retry')}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="admin-create-event">
          <div className="admin-create-event-main">
            {!state && (
              <p className="adm-muted" role="status">
                {t('admin-events:state_loading')}
              </p>
            )}
            {organizations && !organizations.length && (
              <Card title={t('admin-events:create_noOrganizationsTitle')}>
                <p role="status">{t('admin-events:create_noOrganizations')}</p>
                <ButtonLink variant="primary" to="/admin/organizations">
                  {t('admin-events:create_goToOrganizations')}
                </ButtonLink>
              </Card>
            )}
            {organizations && organizations.length > 0 && (
              <>
                <FilterBar
                  search={{
                    value: search,
                    onChange: setSearch,
                    label: t('admin-events:create_search'),
                    placeholder: t('admin-events:create_searchPlaceholder'),
                  }}
                />
                <DataTable<ApprovedOrganization>
                  caption={t('admin-events:create_pickTitle')}
                  columns={columns}
                  rows={rows}
                  rowKey={(row) => row.id}
                  filtered={Boolean(query)}
                  filteredEmpty={<p>{t('admin-events:create_noMatch')}</p>}
                  onClearFilters={() => setSearch('')}
                />
              </>
            )}
          </div>
          {organizations && organizations.length > 0 && (
            <aside className="admin-create-event-side">
              <Card title={t('admin-events:create_nextTitle')}>
                <form
                  className="admin-create-event-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (selected)
                      navigate(
                        '/organizer/events/new?' + new URLSearchParams({ organization: selected }),
                      );
                  }}
                >
                  <p className="admin-create-event-chosen" role="status">
                    {selectedOrganization
                      ? t('admin-events:create_chosen', { organization: selectedOrganization.name })
                      : t('admin-events:create_noneChosen')}
                  </p>
                  <p className="admin-create-event-note">
                    {house ? (
                      <>
                        {t('admin-events:create_houseFound')}{' '}
                        {selected !== house.id && (
                          <Button size="sm" onClick={() => setChoice(house.id)}>
                            {t('admin-events:create_useHouse', { organization: house.name })}
                          </Button>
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
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={!selected}
                    iconEnd={<ArrowRight aria-hidden size={17} />}
                  >
                    {t('admin-events:create_continue')}
                  </Button>
                </form>
              </Card>
              <Callout
                tone="info"
                title={t('admin-events:create_supportTitle')}
                description={t('admin-events:create_supportBody')}
              >
                <ul className="admin-create-event-points">
                  <li>
                    <ShieldCheck size={16} aria-hidden="true" />
                    {t('admin-events:create_supportAudit')}
                  </li>
                  <li>
                    <ShieldCheck size={16} aria-hidden="true" />
                    {t('admin-events:create_supportOwner')}
                  </li>
                </ul>
              </Callout>
            </aside>
          )}
        </div>
      )}
    </Page>
  );
}
