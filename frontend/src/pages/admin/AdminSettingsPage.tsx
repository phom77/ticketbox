import { Activity, Coins, Palette, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Card, DisplayPreferences, Page, PageHeader } from '../../components/ui';
import { ExchangeRatePanel } from '../../features/reporting/ExchangeRatePanel';
import { BusinessSettings } from './settings/BusinessSettings';
import { settingsGroups } from './settings/settingsGroups';
import { SystemStatusTab } from './settings/SystemStatusTab';
import './settings/adminSettings.css';

type Section = 'business' | 'finance' | 'display' | 'status';
const sections: { id: Section; icon: LucideIcon; label: string }[] = [
  { id: 'business', icon: SlidersHorizontal, label: 'admin-platform:tab_business' },
  { id: 'finance', icon: Coins, label: 'admin-platform:group_finance' },
  { id: 'display', icon: Palette, label: 'admin-platform:display_title' },
  { id: 'status', icon: Activity, label: 'admin-platform:tab_status' },
];

function sectionOf(params: URLSearchParams): Section {
  const value = params.get('section') ?? (params.get('tab') === 'status' ? 'status' : '');
  return sections.some((section) => section.id === value) ? (value as Section) : 'business';
}

/** Settings: business rules by group, the exchange rate, personal display choices and read-only System status. */
export function AdminSettingsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const section = sectionOf(params);
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const onDirtyChange = useCallback((group: string, isDirty: boolean) => {
    setDirty((current) => {
      if (current.has(group) === isDirty) return current;
      const next = new Set(current);
      if (isDirty) next.add(group);
      else next.delete(group);
      return next;
    });
  }, []);

  function select(next: Section) {
    const nextParams = new URLSearchParams(params);
    nextParams.delete('tab');
    if (next === 'business') nextParams.delete('section');
    else nextParams.set('section', next);
    setParams(nextParams, { replace: true });
  }

  function jump(id: string) {
    const card = document.getElementById(`settings-group-${id}`);
    card?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    card?.focus({ preventScroll: true });
  }

  return (
    <Page>
      <PageHeader
        title={t('admin-platform:settings_title')}
        description={t('admin-platform:settings_description')}
      />
      <div className="set-layout">
        <nav className="set-index" aria-label={t('admin-platform:settings_tabs')}>
          {sections.map(({ id, icon: Icon, label }) => (
            <div key={id}>
              <button
                type="button"
                aria-current={section === id ? 'page' : undefined}
                onClick={() => select(id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="set-index-label">{t(label)}</span>
                {id === 'business' && dirty.size ? (
                  <span
                    className="set-dot"
                    role="img"
                    aria-label={t('admin-platform:settings_unsaved', { count: dirty.size })}
                  />
                ) : null}
              </button>
              {id === 'business' && section === 'business' ? (
                <ul className="set-jump" aria-label={t('admin-platform:settings_jumpTo')}>
                  {settingsGroups.map((group) => (
                    <li key={group.id}>
                      <button type="button" onClick={() => jump(group.id)}>
                        {t(`admin-platform:group_${group.id}`)}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </nav>
        <div className="set-content">
          {/* Kept mounted while hidden so unsaved edits survive a visit to another section. */}
          <div className="set-content" hidden={section !== 'business'}>
            <BusinessSettings onDirtyChange={onDirtyChange} />
          </div>
          {section === 'finance' ? (
            <Card
              title={t('admin-platform:group_finance')}
              description={t('admin-platform:group_finance_description')}
            >
              <ExchangeRatePanel />
            </Card>
          ) : null}
          {section === 'display' ? (
            <Card
              title={t('admin-platform:display_title')}
              description={t('admin-platform:display_description')}
            >
              <DisplayPreferences />
            </Card>
          ) : null}
          {section === 'status' ? <SystemStatusTab /> : null}
        </div>
      </div>
    </Page>
  );
}
