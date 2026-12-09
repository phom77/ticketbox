import { useTranslation } from 'react-i18next';
import { ButtonLink, Card, SegmentedControl } from '../../components/audience';
import { currentLanguage, languages, selectLanguage, type Language } from '../../i18n';
import { selectTheme, useThemePreference, type Theme } from '../../hooks/useThemePreference';
import './wallet.css';

export function AccountSecurity() {
  const { t } = useTranslation();
  return (
    <Card title={t('customer:account_security')} description={t('customer:account_securityBody')}>
      <div className="wl-actions">
        <ButtonLink to="/forgot-password">{t('customer:account_changePassword')}</ButtonLink>
      </div>
    </Card>
  );
}

export function AccountPreferences() {
  const { t } = useTranslation();
  const { theme } = useThemePreference();
  return (
    <Card title={t('customer:account_preferences')} description={t('wallet:preferences_help')}>
      <div className="wl-form">
        <div className="wl-stack">
          <strong>{t('customer:account_language')}</strong>
          <SegmentedControl<Language>
            label={t('customer:account_language')}
            value={currentLanguage()}
            onChange={(next) => void selectLanguage(next)}
            options={languages.map(({ code, name }) => ({ value: code, label: name }))}
          />
        </div>
        <div className="wl-stack">
          <strong>{t('customer:account_theme')}</strong>
          <SegmentedControl<Theme>
            label={t('customer:account_theme')}
            value={theme}
            onChange={selectTheme}
            options={[
              { value: 'light', label: t('customer:account_themeLight') },
              { value: 'dark', label: t('customer:account_themeDark') },
            ]}
          />
        </div>
        <p className="wl-muted">{t('customer:account_emailNote')}</p>
      </div>
    </Card>
  );
}
