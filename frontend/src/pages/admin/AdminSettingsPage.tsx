import { ArrowUpRight } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ExchangeRatePanel } from '../../features/reporting/ExchangeRatePanel';
import { ESCALATION_DAYS } from './NeedsActionBoard';
import '../organizer/WorkspaceRecords.css';
import '../../features/reporting/reporting.css';
import './AdminSettings.css';

function SettingsSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="admin-settings-section" aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        {hint ? <p>{hint}</p> : null}
      </header>
      {children}
    </section>
  );
}

const manageLinks = [
  { to: '/admin/users', title: 'settingsUsers', note: 'settingsUsersNote' },
  { to: '/admin/organizations', title: 'settingsOrganizations', note: 'settingsOrganizationsNote' },
  { to: '/admin/notifications', title: 'settingsNotifications', note: 'settingsNotificationsNote' },
] as const;

/** Platform-level settings: the editable exchange rate, the policies the platform enforces, and where to manage the rest. */
export function AdminSettingsPage() {
  const { t } = useTranslation();
  return (
    <>
      <AdminPageHeader title={t('shared:operationsSettings')} />
      <div className="admin-settings">
        <SettingsSection title={t('admin:settingsCurrency')}>
          <ExchangeRatePanel />
        </SettingsSection>

        <SettingsSection title={t('admin:settingsPolicies')} hint={t('admin:settingsPoliciesHint')}>
          <dl className="admin-settings-facts">
            <div>
              <dt>{t('admin:settingsReportingZone')}</dt>
              <dd>{t('admin:settingsReportingZoneValue')}</dd>
            </div>
            <div>
              <dt>{t('admin:settingsBaseCurrency')}</dt>
              <dd>{t('admin:settingsBaseCurrencyValue')}</dd>
            </div>
            <div>
              <dt>{t('admin:settingsOrderExpiry')}</dt>
              <dd>{t('admin:settingsOrderExpiryValue', { count: 15 })}</dd>
            </div>
            <div>
              <dt>{t('admin:settingsRefundEscalation')}</dt>
              <dd>{t('admin:settingsRefundEscalationValue', { count: ESCALATION_DAYS })}</dd>
            </div>
            <div>
              <dt>{t('admin:settingsPaymentProviders')}</dt>
              <dd>MoMo, VNPAY</dd>
            </div>
          </dl>
        </SettingsSection>

        <SettingsSection title={t('admin:settingsManage')}>
          <ul className="admin-settings-links">
            {manageLinks.map((item) => (
              <li key={item.to}>
                <Link to={item.to}>
                  <span>
                    <strong>{t(`admin:${item.title}`)}</strong>
                    <small>{t(`admin:${item.note}`)}</small>
                  </span>
                  <ArrowUpRight aria-hidden="true" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </SettingsSection>
      </div>
    </>
  );
}
