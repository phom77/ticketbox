import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isRequestCanceled } from '../../api/client';
import { getApprovedOrganizations } from '../../api/organizations';
import {
  getPlatformSettings,
  type PlatformService,
  type PlatformSetting,
} from '../../api/platformSettings';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { numberFormatter } from '../../data/formatters';
import { ExchangeRatePanel } from '../../features/reporting/ExchangeRatePanel';
import {
  formatBytes,
  formatDuration,
  safeHttpUrl,
  splitList,
  truth,
} from '../../features/settings/settingsFormat';
import { ESCALATION_DAYS } from './NeedsActionBoard';
import '../organizer/WorkspaceRecords.css';
import '../../features/reporting/reporting.css';
import './AdminSettings.css';

const services: PlatformService[] = ['catalog', 'ticketing', 'payment', 'notification', 'identity'];
const integer = numberFormatter();
/** Unpaid orders expire after this many minutes (Ticketing). */
const ORDER_EXPIRY_MINUTES = 15;

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; values: PlatformSetting[] };
type Kind =
  | 'flag'
  | 'configured'
  | 'iso'
  | 'ms'
  | 'bytes'
  | 'count'
  | 'text'
  | 'provider'
  | 'publication'
  | 'origins';
type Row =
  | { id: string; service: PlatformService; key: string; kind: Kind }
  | { id: string; fixed: string; source: string };
type SectionSpec = { id: string; services: PlatformService[]; rows: Row[]; intro?: ReactNode };

const sections: SectionSpec[] = [
  {
    id: 'sales',
    services: ['catalog'],
    rows: [
      {
        id: 'publication',
        service: 'catalog',
        key: 'publication.organizations',
        kind: 'publication',
      },
      { id: 'legacy', service: 'catalog', key: 'organizer.legacyReadOnly', kind: 'flag' },
      { id: 'expiry', fixed: 'expiry', source: 'web' },
      { id: 'escalation', fixed: 'escalation', source: 'web' },
    ],
  },
  {
    id: 'payments',
    services: ['payment', 'ticketing'],
    rows: [
      { id: 'profile', service: 'payment', key: 'profile', kind: 'text' },
      { id: 'mock', service: 'payment', key: 'provider.mock', kind: 'provider' },
      { id: 'momo', service: 'payment', key: 'provider.momo', kind: 'provider' },
      { id: 'vnpay', service: 'payment', key: 'provider.vnpay', kind: 'provider' },
      { id: 'worker', service: 'payment', key: 'worker.intervalMs', kind: 'ms' },
      { id: 'creates', service: 'ticketing', key: 'payment.maxConcurrentCreates', kind: 'count' },
      { id: 'recon', service: 'ticketing', key: 'payment.reconciliationIntervalMs', kind: 'ms' },
    ],
  },
  {
    id: 'queue',
    services: ['ticketing'],
    rows: [
      { id: 'adaptive', service: 'ticketing', key: 'queue.adaptiveEnabled', kind: 'flag' },
      { id: 'open', service: 'ticketing', key: 'queue.waitingRoomOpenBefore', kind: 'iso' },
      { id: 'shopping', service: 'ticketing', key: 'queue.shoppingSessionTtl', kind: 'iso' },
      { id: 'waiting', service: 'ticketing', key: 'queue.waitingPresenceTtl', kind: 'iso' },
      { id: 'presence', service: 'ticketing', key: 'queue.adaptivePresenceTtl', kind: 'iso' },
      { id: 'capacity', service: 'ticketing', key: 'queue.admissionCapacity', kind: 'count' },
      { id: 'global', service: 'ticketing', key: 'queue.globalAdmissionCapacity', kind: 'count' },
    ],
  },
  {
    id: 'notifications',
    services: ['notification', 'ticketing'],
    rows: [
      { id: 'email', service: 'notification', key: 'email.configured', kind: 'configured' },
      { id: 'host', service: 'notification', key: 'email.host', kind: 'text' },
      { id: 'port', service: 'notification', key: 'email.port', kind: 'text' },
      { id: 'sender', service: 'notification', key: 'email.sender', kind: 'text' },
      { id: 'reset', service: 'notification', key: 'passwordReset.webOrigin', kind: 'text' },
      { id: 'delivery', service: 'notification', key: 'delivery.intervalMs', kind: 'ms' },
      { id: 'reminders', service: 'ticketing', key: 'reminders.intervalMs', kind: 'ms' },
    ],
  },
  {
    id: 'accounts',
    services: ['identity'],
    rows: [
      { id: 'session', service: 'identity', key: 'session.lifetime', kind: 'iso' },
      { id: 'resetKey', service: 'identity', key: 'passwordReset.configured', kind: 'configured' },
      { id: 'resetLife', service: 'identity', key: 'passwordReset.linkLifetime', kind: 'iso' },
      { id: 'origins', service: 'identity', key: 'web.allowedOrigins', kind: 'origins' },
    ],
  },
  {
    id: 'content',
    services: ['catalog', 'identity'],
    rows: [
      { id: 'bioProvider', service: 'catalog', key: 'artistBio.provider', kind: 'text' },
      { id: 'bioKey', service: 'catalog', key: 'artistBio.providerConfigured', kind: 'configured' },
      { id: 'bioModel', service: 'catalog', key: 'artistBio.model', kind: 'text' },
      { id: 'bioSize', service: 'catalog', key: 'artistBio.maxFileSize', kind: 'bytes' },
      { id: 'bioPages', service: 'catalog', key: 'artistBio.maxPages', kind: 'count' },
      { id: 'poster', service: 'catalog', key: 'poster.storageConfigured', kind: 'configured' },
      { id: 'posterSize', service: 'catalog', key: 'poster.maxFileSize', kind: 'bytes' },
      { id: 'logo', service: 'identity', key: 'logo.storageConfigured', kind: 'configured' },
    ],
  },
];

function Badge({ tone, children }: { tone: 'success' | 'muted' | 'warning'; children: ReactNode }) {
  return <span className={`status-badge badge-${tone}`}>{children}</span>;
}

function SettingValue({
  row,
  values,
  organizationNames,
}: {
  row: Extract<Row, { key: string }>;
  values: Map<string, PlatformSetting>;
  organizationNames: Map<string, string>;
}) {
  const { t } = useTranslation();
  const setting = values.get(`${row.service}:${row.key}`);
  if (!setting) return <span className="admin-settings-muted">—</span>;
  const raw = setting.value;
  const notSet = <span className="admin-settings-muted">{t('admin:ps_notSet')}</span>;
  switch (row.kind) {
    case 'configured':
    case 'flag': {
      const answer = truth(raw);
      if (answer === 'unknown') return <>{raw}</>;
      const on = answer === 'yes';
      const labels =
        row.kind === 'flag'
          ? [t('admin:ps_enabled'), t('admin:ps_disabled')]
          : [t('admin:ps_configured'), t('admin:ps_notConfigured')];
      return <Badge tone={on ? 'success' : 'muted'}>{on ? labels[0] : labels[1]}</Badge>;
    }
    case 'provider': {
      const answer = truth(raw);
      const mode = values.get(`${row.service}:${row.key}.mode`)?.value;
      return (
        <span className="admin-settings-badges">
          <Badge tone={answer === 'yes' ? 'success' : 'muted'}>
            {answer === 'yes' ? t('admin:ps_configured') : t('admin:ps_notConfigured')}
          </Badge>
          {answer === 'yes' && (mode === 'sandbox' || mode === 'production') ? (
            <Badge tone={mode === 'production' ? 'success' : 'warning'}>
              {t(mode === 'production' ? 'admin:ps_production' : 'admin:ps_sandbox')}
            </Badge>
          ) : null}
        </span>
      );
    }
    case 'iso':
    case 'ms':
      return <>{formatDuration(raw, row.kind) ?? raw}</>;
    case 'bytes':
      return <>{formatBytes(raw) ?? raw}</>;
    case 'count':
      return <>{Number.isFinite(Number(raw)) ? integer.format(Number(raw)) : raw}</>;
    case 'publication': {
      if (raw === 'all') return <>{t('admin:ps_allOrganizations')}</>;
      if (raw === 'none') return <>{t('admin:ps_noOrganizations')}</>;
      return (
        <ul className="admin-settings-list">
          {splitList(raw).map((id) => (
            <li key={id}>{organizationNames.get(id) ?? id}</li>
          ))}
        </ul>
      );
    }
    case 'origins': {
      const list = splitList(raw);
      return list.length ? (
        <ul className="admin-settings-list">
          {list.map((origin) => (
            <li key={origin}>{origin}</li>
          ))}
        </ul>
      ) : (
        notSet
      );
    }
    default:
      return raw === 'not set' || raw === '' ? notSet : <>{raw}</>;
  }
}

/** Platform settings: the editable USD rate, then each service's read-only configuration, loaded per section. */
export function AdminSettingsPage() {
  const { t } = useTranslation();
  const [states, setStates] = useState<Record<string, Loaded>>({});
  const [attempt, setAttempt] = useState<Record<string, number>>({});
  const [organizationNames, setOrganizationNames] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const controller = new AbortController();
    for (const service of services) {
      getPlatformSettings(service, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted)
            setStates((current) => ({
              ...current,
              [service]: { status: 'ready', values: data.values },
            }));
        })
        .catch((failure: unknown) => {
          if (!controller.signal.aborted && !isRequestCanceled(failure))
            setStates((current) => ({ ...current, [service]: { status: 'error' } }));
        });
    }
    return () => controller.abort();
    // attempt changes only for a retried service; the others reload too, which is harmless and read-only.
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    getApprovedOrganizations(controller.signal)
      .then((items) => setOrganizationNames(new Map(items.map((item) => [item.id, item.name]))))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const retry = useCallback((targets: PlatformService[]) => {
    setStates((current) => {
      const next = { ...current };
      for (const service of targets) next[service] = { status: 'loading' };
      return next;
    });
    setAttempt((current) => ({ ...current, retry: (current.retry ?? 0) + 1 }));
  }, []);

  const values = useMemo(() => {
    const map = new Map<string, PlatformSetting>();
    for (const service of services) {
      const state = states[service];
      if (state?.status === 'ready')
        for (const item of state.values) map.set(`${service}:${item.key}`, item);
    }
    return map;
  }, [states]);

  const supportUrl = safeHttpUrl(import.meta.env.VITE_SUPPORT_URL);
  const termsUrl = safeHttpUrl(import.meta.env.VITE_TERMS_URL);

  return (
    <>
      <AdminPageHeader
        title={t('shared:operationsSettings')}
        description={t('admin:ps_readOnlyNote')}
      />
      <div className="admin-settings">
        <section className="admin-settings-section" aria-labelledby="settings-finance">
          <header>
            <h2 id="settings-finance">{t('admin:ps_finance')}</h2>
          </header>
          <ExchangeRatePanel />
          <dl className="admin-settings-rows">
            <FixedRow label={t('admin:ps_currency')} value="VND" source="web" />
            <FixedRow
              label={t('admin:ps_timezone')}
              value={t('admin:ps_timezoneValue')}
              source="web"
            />
          </dl>
        </section>

        {sections.map((section) => {
          const relevant = section.services.map((service) => states[service]);
          const failed = section.services.filter((service) => states[service]?.status === 'error');
          const loading = relevant.some((state) => !state || state.status === 'loading');
          return (
            <section
              key={section.id}
              className="admin-settings-section"
              aria-labelledby={`settings-${section.id}`}
            >
              <header>
                <h2 id={`settings-${section.id}`}>{t(`admin:ps_section_${section.id}`)}</h2>
              </header>
              {failed.length > 0 ? (
                <div className="admin-settings-error">
                  <p role="alert">{t('admin:ps_loadError')}</p>
                  <button
                    type="button"
                    className="admin-secondary-action ops-compact"
                    onClick={() => retry(failed)}
                  >
                    <RefreshCw aria-hidden="true" size={15} />
                    {t('admin:ps_retry')}
                  </button>
                </div>
              ) : loading ? (
                <p role="status" className="admin-settings-muted">
                  {t('admin:ps_loading')}
                </p>
              ) : (
                <dl className="admin-settings-rows">
                  {section.rows.map((row) =>
                    'fixed' in row ? (
                      <FixedRow
                        key={row.id}
                        label={t(`admin:ps_row_${row.id}`)}
                        value={
                          row.fixed === 'expiry'
                            ? t('admin:ps_minutes', { count: ORDER_EXPIRY_MINUTES })
                            : t('admin:ps_days', { count: ESCALATION_DAYS })
                        }
                        source={row.source}
                      />
                    ) : (
                      <div key={row.id} className="admin-settings-row">
                        <dt>{t(`admin:ps_row_${row.id}`)}</dt>
                        <dd>
                          <SettingValue
                            row={row}
                            values={values}
                            organizationNames={organizationNames}
                          />
                        </dd>
                        <dd className="admin-settings-source">
                          {values.get(`${row.service}:${row.key}`)?.source}
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
              )}
            </section>
          );
        })}

        <section className="admin-settings-section" aria-labelledby="settings-support">
          <header>
            <h2 id="settings-support">{t('admin:ps_section_support')}</h2>
          </header>
          <dl className="admin-settings-rows">
            <LinkRow
              label={t('admin:ps_row_supportUrl')}
              url={supportUrl}
              source="VITE_SUPPORT_URL"
            />
            <LinkRow label={t('admin:ps_row_termsUrl')} url={termsUrl} source="VITE_TERMS_URL" />
          </dl>
        </section>
      </div>
    </>
  );
}

function FixedRow({ label, value, source }: { label: string; value: string; source: string }) {
  return (
    <div className="admin-settings-row">
      <dt>{label}</dt>
      <dd>{value}</dd>
      <dd className="admin-settings-source">{source}</dd>
    </div>
  );
}

function LinkRow({ label, url, source }: { label: string; url: string | null; source: string }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="admin-settings-row">
      <dt id={id}>{label}</dt>
      <dd>
        {url ? (
          <a href={url} target="_blank" rel="noreferrer noopener" aria-labelledby={id}>
            {url}
          </a>
        ) : (
          <span className="admin-settings-muted">{t('admin:ps_notSet')}</span>
        )}
      </dd>
      <dd className="admin-settings-source">{source}</dd>
    </div>
  );
}
