import { useTranslation } from 'react-i18next';
import { ButtonLink, SegmentedControl } from '../../components/audience';
import { currentLanguage, languages, selectLanguage, type Language } from '../../i18n';
import { selectTheme, useThemePreference, type Theme } from '../../hooks/useThemePreference';
import './wallet.css';

export function AccountSecurity() {
  const { t } = useTranslation();
  return (
    <section className="wl-panel-section" aria-labelledby="account-security-title">
      <h2 className="wl-subhead" id="account-security-title">
        {t('customer:account_changePassword')}
      </h2>
      <p className="wl-muted">{t('customer:account_securityBody')}</p>
      <div className="wl-actions">
        <ButtonLink to="/forgot-password">{t('customer:account_changePassword')}</ButtonLink>
      </div>
    </section>
  );
}

export function AccountPreferences() {
  const { t } = useTranslation();
  const { theme } = useThemePreference();
  return (
    <div className="wl-panel-section">
      <div className="wl-stack">
        <h2 className="wl-subhead">{t('customer:account_language')}</h2>
        <SegmentedControl<Language>
          label={t('customer:account_language')}
          appearance="chips"
          value={currentLanguage()}
          onChange={(next) => void selectLanguage(next)}
          options={languages.map(({ code, name }) => ({ value: code, label: name }))}
        />
      </div>
      <div className="wl-stack">
        <h2 className="wl-subhead">{t('customer:account_theme')}</h2>
        <SegmentedControl<Theme>
          label={t('customer:account_theme')}
          appearance="chips"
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
  );
}
