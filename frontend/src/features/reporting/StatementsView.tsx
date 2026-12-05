import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Download, FilePlus2, RefreshCw } from 'lucide-react';
import { ApiClientError } from '../../api/client';
import { getSalesEvents } from '../../api/sales';
import { getOrganizationProfile, type OrganizationProfile } from '../../api/organizationProfile';
import {
  downloadStatement,
  getEligibleStatements,
  getStatements,
  issueStatement,
  type EligibleScope,
  type Statement,
  type StatementPage,
} from '../../api/statements';
import { useToast } from '../../components/feedback/toast-context';
import {
  Badge,
  Button,
  Callout,
  Card,
  ConfirmDialog,
  DataTable,
  DescriptionList,
  EmptyState,
  FilterBar,
  type DataTableColumn,
} from '../../components/ui';
import { formatAdminDateTime } from '../format/adminDateTime';
import { useOrganization } from '../organizations/OrganizationProvider';
import { CurrencyNote } from './CurrencyNote';
import { ReportEventPicker } from './ReportEventPicker';
import { integer, money } from './salesFormat';
import { useDisplayMoney, type DisplayMoney } from './useDisplayMoney';
import './reports.css';

type Target = { scope: EligibleScope } | { statement: Statement };

const day = 86400000;

/** Reconciliation filtered to the statement's performance or event, over a period that covers its sales. */
function reconciliationLink(statement: Statement) {
  const params = new URLSearchParams({ view: 'reconciliation' });
  params.set(statement.scopeType === 'PERFORMANCE' ? 'concertId' : 'eventId', statement.scopeId);
  const issuedAt = new Date(statement.issuedAt).getTime();
  params.set('from', new Date(issuedAt - 365 * day).toISOString().slice(0, 10));
  params.set('to', new Date(issuedAt + day).toISOString().slice(0, 10));
  return `/organizer/reports?${params}`;
}

type ProfileState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; profile: OrganizationProfile };

function Pager({
  page,
  hasMore,
  label,
  onPage,
}: {
  page: number;
  hasMore: boolean;
  label: string;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  if (page <= 0 && !hasMore) return null;
  return (
    <nav className="reports-pager" aria-label={label}>
      <Button size="sm" disabled={page <= 0} onClick={() => onPage(page - 1)}>
        {t('statements:previousPage')}
      </Button>
      <span>{t('statements:pageNumber', { page: page + 1 })}</span>
      <Button size="sm" disabled={!hasMore} onClick={() => onPage(page + 1)}>
        {t('statements:nextPage')}
      </Button>
    </nav>
  );
}

/** Statements are VND documents: VND first, with the converted amount as a secondary line. */
function StatementMoney({ display, vnd }: { display: DisplayMoney; vnd: number }) {
  return (
    <span className="reports-primary" data-align="end">
      <span>{money.format(vnd)}</span>
      {display.currency === 'USD' ? <small>{display.format(vnd)}</small> : null}
    </span>
  );
}

/** Reports > Statements: scopes that are ready for a statement, and the statements already issued. */
export function StatementsView() {
  const { t } = useTranslation();
  const toast = useToast();
  const organization = useOrganization();
  const organizationId = organization?.selected?.id;
  const display = useDisplayMoney();
  const [eligible, setEligible] = useState<StatementPage<EligibleScope>>();
  const [issued, setIssued] = useState<StatementPage<Statement>>();
  const [readyPage, setReadyPage] = useState(0);
  const [issuedPage, setIssuedPage] = useState(0);
  const [search, setSearch] = useState('');
  const [eventId, setEventId] = useState('');
  const [error, setError] = useState(false);
  const [target, setTarget] = useState<Target>();
  const [profile, setProfile] = useState<ProfileState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getEligibleStatements(search.trim() || undefined, readyPage, controller.signal)
      .then((ready) => {
        setEligible(ready);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [search, readyPage, organizationId, attempt]);

  useEffect(() => {
    const controller = new AbortController();
    getStatements(eventId || undefined, issuedPage, controller.signal)
      .then((done) => {
        setIssued(done);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [eventId, issuedPage, organizationId, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  const loadProfile = useCallback(async () => {
    setProfile({ status: 'loading' });
    if (!organizationId) {
      setProfile({ status: 'failed' });
      return;
    }
    try {
      setProfile({ status: 'ready', profile: await getOrganizationProfile(organizationId) });
    } catch (failure) {
      void failure;
      setProfile({ status: 'failed' });
    }
  }, [organizationId]);

  function confirm(next: Target) {
    setTarget(next);
    void loadProfile();
  }

  async function issue() {
    if (!target) return;
    const scope = 'scope' in target ? target.scope : undefined;
    const statement = 'statement' in target ? target.statement : undefined;
    setBusy(true);
    try {
      const result = await issueStatement(
        scope?.scopeType ?? statement!.scopeType,
        scope?.scopeId ?? statement!.scopeId,
        scope?.statementRevision ?? statement?.revision ?? 0,
      );
      toast.success(t('statements:issued', { number: result.data.statement.number }));
      if (result.data.logoOmitted) toast.error(t('statements:logoOmitted'));
      setTarget(undefined);
      reload();
    } catch (failure) {
      const status = failure instanceof ApiClientError ? failure.status : 0;
      toast.error(
        failure instanceof ApiClientError ? failure.message : t('statements:issueFailed'),
      );
      if (status === 409) {
        setTarget(undefined);
        reload();
      }
    } finally {
      setBusy(false);
    }
  }

  async function download(statement: Statement, format: 'pdf' | 'csv') {
    setDownloading(`${statement.id}:${format}`);
    try {
      const result = await downloadStatement(statement.id, format);
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename ?? `${statement.number}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      toast.error(
        failure instanceof ApiClientError ? failure.message : t('statements:downloadFailed'),
      );
    } finally {
      setDownloading('');
    }
  }

  const readyColumns: DataTableColumn<EligibleScope>[] = [
    {
      key: 'scope',
      header: t('statements:scope'),
      cell: (row) => (
        <span className="reports-primary">
          <strong>{row.title}</strong>
          <small>
            {row.scopeType === 'EVENT'
              ? t('statements:eventScope', { count: row.performanceCount })
              : t('statements:performanceScope')}
          </small>
        </span>
      ),
    },
    {
      key: 'ended',
      header: t('statements:ended'),
      cell: (row) => (row.endsAt ? formatAdminDateTime(row.endsAt) : '–'),
    },
    {
      key: 'net',
      header: t('statements:netToDate'),
      numeric: true,
      cell: (row) => <StatementMoney display={display} vnd={row.netSales} />,
    },
    {
      key: 'statement',
      header: t('statements:statement'),
      cell: (row) =>
        row.statementNumber ? (
          <span className="reports-primary">
            <span>{row.statementNumber}</span>
            <span className="reports-badges">
              {row.outOfDate ? <Badge tone="warning">{t('statements:outOfDate')}</Badge> : null}
              {row.detailsChanged ? (
                <Badge tone="warning">{t('statements:detailsChanged')}</Badge>
              ) : null}
            </span>
          </span>
        ) : (
          t('statements:none')
        ),
    },
    {
      key: 'actions',
      header: t('statements:actions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (row) => (
        <Button
          variant="primary"
          size="sm"
          icon={<FilePlus2 size={16} aria-hidden="true" />}
          onClick={() => confirm({ scope: row })}
          aria-label={t(row.statementNumber ? 'statements:reissueNamed' : 'statements:issueNamed', {
            title: row.title,
          })}
        >
          {t(row.statementNumber ? 'statements:reissue' : 'statements:issue')}
        </Button>
      ),
    },
  ];

  const issuedColumns: DataTableColumn<Statement>[] = [
    {
      key: 'number',
      header: t('statements:number'),
      cell: (statement) => (
        <span className="reports-primary">
          <strong>{statement.number}</strong>
          <small>{t('statements:revision', { revision: statement.revision })}</small>
        </span>
      ),
    },
    { key: 'scope', header: t('statements:scope'), cell: (statement) => statement.scope.title },
    {
      key: 'issuedAt',
      header: t('statements:issuedAt'),
      cell: (statement) => formatAdminDateTime(statement.issuedAt),
    },
    {
      key: 'net',
      header: t('statements:net'),
      numeric: true,
      cell: (statement) => <StatementMoney display={display} vnd={statement.totals.netSales} />,
    },
    {
      key: 'state',
      header: t('statements:state'),
      cell: (statement) => (
        <span className="reports-primary">
          <span className="reports-badges">
            {statement.status === 'SUPERSEDED' ? (
              <Badge>
                {t('statements:supersededBy', { number: statement.supersededByNumber })}
              </Badge>
            ) : statement.outOfDate || statement.detailsChanged ? (
              <>
                {statement.outOfDate ? (
                  <Badge tone="warning">{t('statements:outOfDateLong')}</Badge>
                ) : null}
                {statement.detailsChanged ? (
                  <Badge tone="warning">{t('statements:detailsChangedLong')}</Badge>
                ) : null}
              </>
            ) : (
              <Badge tone="success">{t('statements:upToDate')}</Badge>
            )}
          </span>
          {statement.totals.unreconciledOrders > 0 ? (
            <small>
              {t('statements:unreconciled', {
                count: statement.totals.unreconciledOrders,
                formatted: integer.format(statement.totals.unreconciledOrders),
              })}{' '}
              <Link to={reconciliationLink(statement)}>{t('statements:openReconciliation')}</Link>
            </small>
          ) : null}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('statements:actions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (statement) => (
        <span className="reports-actions">
          {statement.status === 'CURRENT' && (statement.outOfDate || statement.detailsChanged) ? (
            <Button
              variant="primary"
              size="sm"
              icon={<FilePlus2 size={16} aria-hidden="true" />}
              onClick={() => confirm({ statement })}
            >
              {t('statements:reissue')}
            </Button>
          ) : null}
          {(['pdf', 'csv'] as const).map((format) => (
            <Button
              key={format}
              size="sm"
              icon={<Download size={16} aria-hidden="true" />}
              disabled={downloading === `${statement.id}:${format}`}
              aria-label={t('statements:downloadNamed', {
                format: format.toUpperCase(),
                number: statement.number,
              })}
              onClick={() => void download(statement, format)}
            >
              {format.toUpperCase()}
            </Button>
          ))}
        </span>
      ),
    },
  ];

  if (error && !eligible) {
    return (
      <div role="alert">
        <EmptyState
          title={t('statements:loadError')}
          action={
            <Button size="sm" icon={<RefreshCw size={16} aria-hidden="true" />} onClick={reload}>
              {t('statements:retry')}
            </Button>
          }
        />
      </div>
    );
  }

  const missing =
    profile.status === 'ready' && (!profile.profile.legalName || !profile.profile.taxCode);
  const reissue = !!target && ('statement' in target || !!target.scope.statementNumber);

  return (
    <div className="reports-body">
      <CurrencyNote display={display} />
      <Card
        title={t('statements:readyTitle')}
        description={t('statements:readyHelp')}
        padding="none"
      >
        <div className="reports-card-tabs">
          <FilterBar
            search={{
              value: search,
              onChange: (value) => {
                setSearch(value);
                setReadyPage(0);
              },
              label: t('statements:search'),
              placeholder: t('statements:searchPlaceholder'),
            }}
          />
        </div>
        <DataTable
          caption={t('statements:readyTitle')}
          columns={readyColumns}
          rows={eligible?.content ?? []}
          rowKey={(row) => `${row.scopeType}-${row.scopeId}`}
          loading={!eligible}
          filtered={!!search.trim()}
          empty={<p>{t('statements:readyEmpty')}</p>}
          filteredEmpty={<p>{t('statements:readyNoMatch')}</p>}
          onClearFilters={() => {
            setSearch('');
            setReadyPage(0);
          }}
        />
        <Pager
          page={readyPage}
          hasMore={!!eligible?.hasMore}
          label={t('statements:readyPagination')}
          onPage={setReadyPage}
        />
      </Card>

      <Card
        title={t('statements:issuedTitle')}
        padding="none"
        action={
          <label className="reports-field">
            <span className="sr-only">{t('statements:eventFilter')}</span>
            <ReportEventPicker
              label={t('statements:eventFilter')}
              allLabel={t('statements:allEvents')}
              placeholder={t('statements:searchEvents')}
              value={eventId}
              reloadKey={organizationId}
              load={(term, signal) =>
                getSalesEvents(term || undefined, 50, signal).then((result) =>
                  result.content.map((event) => ({ id: event.eventId, title: event.title })),
                )
              }
              onChange={(id) => {
                setEventId(id);
                setIssuedPage(0);
              }}
            />
          </label>
        }
      >
        <DataTable
          caption={t('statements:issuedTitle')}
          columns={issuedColumns}
          rows={issued?.content ?? []}
          rowKey={(statement) => statement.id}
          loading={!issued}
          filtered={!!eventId}
          empty={<p>{t('statements:issuedEmpty')}</p>}
          onClearFilters={() => {
            setEventId('');
            setIssuedPage(0);
          }}
        />
        <Pager
          page={issuedPage}
          hasMore={!!issued?.hasMore}
          label={t('statements:pagination')}
          onPage={setIssuedPage}
        />
      </Card>
      <p className="reports-note">{t('statements:notPayout')}</p>

      {target ? (
        <ConfirmDialog
          destructive={false}
          title={t(reissue ? 'statements:reissueTitle' : 'statements:confirmTitle')}
          description={t('statements:confirmDescription')}
          confirmLabel={t(reissue ? 'statements:confirmReissue' : 'statements:confirmIssue')}
          cancelLabel={t('statements:cancel')}
          loading={busy}
          confirmDisabled={profile.status !== 'ready'}
          onConfirm={() => void issue()}
          onClose={() => setTarget(undefined)}
        >
          <div className="reports-preview">
            <h3>{t('statements:previewTitle')}</h3>
            {profile.status === 'loading' ? (
              <p role="status">{t('statements:previewLoading')}</p>
            ) : null}
            {profile.status === 'failed' ? (
              <Callout
                tone="danger"
                role="alert"
                title={t('statements:previewFailed')}
                actions={
                  <Button
                    size="sm"
                    icon={<RefreshCw size={16} aria-hidden="true" />}
                    onClick={() => void loadProfile()}
                  >
                    {t('statements:retry')}
                  </Button>
                }
              />
            ) : null}
            {profile.status === 'ready' ? (
              <DescriptionList
                items={[
                  {
                    label: t('statements:legalName'),
                    value: profile.profile.legalName ?? t('statements:notProvided'),
                  },
                  {
                    label: t('statements:taxCode'),
                    value: profile.profile.taxCode ?? t('statements:notProvided'),
                  },
                  {
                    label: t('statements:billingAddress'),
                    value: profile.profile.billingAddress ?? t('statements:notProvided'),
                  },
                ]}
              />
            ) : null}
            {missing ? (
              <Callout
                tone="warning"
                role="alert"
                title={t('statements:missingDetails')}
                actions={
                  <Link
                    className="tb-button tb-button-secondary tb-button-sm"
                    to="/organizer/settings?section=details"
                  >
                    <span>{t('statements:openSettings')}</span>
                  </Link>
                }
              />
            ) : null}
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
