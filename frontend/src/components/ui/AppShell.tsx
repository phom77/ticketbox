import { LogOut, Menu as MenuIcon, Ticket, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation, type Location } from 'react-router-dom';
import { currentLanguage, languages, selectLanguage, type Language } from '../../i18n';
import { useThemePreference } from '../../hooks/useThemePreference';
import { useNavLayoutPreference, type NavLayout } from '../../hooks/useNavLayoutPreference';
import { WorkspaceSelect } from '../WorkspaceSelect';
import { CountBadge } from './Badge';
import { Menu } from './Menu';
import { PortalTargetProvider } from './portal';
import { SegmentedControl } from './SegmentedControl';
import type { BadgeTone } from './statusTones';

export type ShellNavItem = {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  count?: number;
  countTone?: BadgeTone;
  /** Spoken count, for example "14 waiting". */
  countLabel?: string;
  /** Overrides path matching, for items that share a path and differ by query. */
  isActive?: (location: Location) => boolean;
};

const drawerQuery = '(max-width: 1023px)';
function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(drawerQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
const narrowNow = () => window.matchMedia(drawerQuery).matches;

function matches(item: ShellNavItem, location: Location) {
  if (item.isActive) return item.isActive(location);
  const path = location.pathname.replace(/\/$/, '') || '/';
  const target = item.to.split('?')[0];
  return item.end ? path === target : path === target || path.startsWith(target + '/');
}

function NavEntry({
  item,
  location,
  variant,
  onNavigate,
}: {
  item: ShellNavItem;
  location: Location;
  variant: 'pill' | 'row';
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const active = matches(item, location);
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={variant === 'pill' ? 'tb-nav-pill' : 'tb-nav-row'}
      aria-current={active ? 'page' : undefined}
      data-active={active || undefined}
      onClick={onNavigate}
    >
      <Icon size={17} aria-hidden="true" />
      <span className="tb-nav-label">{item.label}</span>
      <CountBadge count={item.count} tone={item.countTone} label={item.countLabel} />
    </NavLink>
  );
}

/** The personal display preferences: theme and navigation layout. Reused on the Settings page. */
export function DisplayPreferences() {
  const { t } = useTranslation('ui');
  const { theme, dark, toggleTheme } = useThemePreference();
  const { layout, setLayout } = useNavLayoutPreference();
  return (
    <div className="tb-preferences">
      <div className="tb-preference">
        <span className="tb-preference-label">{t('ui:shell_theme')}</span>
        <SegmentedControl
          label={t('ui:shell_theme')}
          value={theme}
          onChange={(next) => {
            if ((next === 'dark') !== dark) toggleTheme();
          }}
          options={[
            { value: 'light', label: t('ui:shell_themeLight') },
            { value: 'dark', label: t('ui:shell_themeDark') },
          ]}
        />
      </div>
      <div className="tb-preference">
        <span className="tb-preference-label">{t('ui:shell_navLayout')}</span>
        <SegmentedControl<NavLayout>
          label={t('ui:shell_navLayout')}
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'top', label: t('ui:shell_navTop') },
            { value: 'sidebar', label: t('ui:shell_navSidebar') },
          ]}
        />
      </div>
    </div>
  );
}

function AccountMenu({
  name,
  role,
  links,
  onLogout,
}: {
  name: string;
  role: string;
  links: { to: string; label: string; icon: LucideIcon }[];
  onLogout: () => void;
}) {
  const { t } = useTranslation(['ui', 'common']);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      const node = event.target as Node;
      // Select popups render in the portal root, outside this menu.
      if (root.current?.contains(node) || (node as Element).closest?.('.workspace-select-popup'))
        return;
      setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="tb-account" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="tb-account-trigger"
        aria-expanded={open}
        aria-controls="tb-account-panel"
        aria-label={t('ui:shell_account', { name })}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="tb-avatar" aria-hidden="true">
          {name
            .split(/\s+/)
            .slice(-2)
            .map((word) => word.charAt(0))
            .join('')
            .toUpperCase()}
        </span>
        <span className="tb-account-copy" aria-hidden="true">
          <strong>{name}</strong>
          <small>{role}</small>
        </span>
      </button>
      {open ? (
        <div className="tb-popover tb-account-panel" id="tb-account-panel">
          <DisplayPreferences />
          <div className="tb-preference">
            <WorkspaceSelect
              label={t('common:language')}
              value={currentLanguage()}
              onChange={(language) => void selectLanguage(language as Language)}
              options={languages.map(({ code, name: languageName }) => ({
                value: code,
                label: languageName,
                lang: code,
              }))}
            />
          </div>
          <div className="tb-account-links">
            {links.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="tb-menu-item" onClick={() => setOpen(false)}>
                <Icon size={16} aria-hidden="true" />
                {label}
              </Link>
            ))}
            <button type="button" className="tb-menu-item" data-destructive="" onClick={onLogout}>
              <LogOut size={16} aria-hidden="true" />
              {t('ui:shell_logout')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The workspace frame: brand, navigation (top pill bar or left sidebar, chosen by the user),
 * utilities and the account menu; a slide-over drawer below 1024px. Owns the theme and the portal root.
 */
export function AppShell({
  brandLabel,
  homeTo,
  navigation,
  more = [],
  moreLabel,
  utilities,
  user,
  accountLinks = [],
  onLogout,
  banner,
  children,
}: {
  brandLabel: string;
  homeTo: string;
  navigation: ShellNavItem[];
  /** Secondary destinations, in the "More" menu (top bar) or a second group (sidebar). */
  more?: ShellNavItem[];
  moreLabel: string;
  utilities?: ReactNode;
  user: { name: string; role: string };
  accountLinks?: { to: string; label: string; icon: LucideIcon }[];
  onLogout: () => void;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation('ui');
  const location = useLocation();
  const { theme } = useThemePreference();
  const { layout } = useNavLayoutPreference();
  const narrow = useSyncExternalStore(subscribeToWidth, narrowNow, () => false);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const moreActive = more.some((item) => matches(item, location));
  const effectiveLayout: NavLayout = narrow ? 'top' : layout;

  useEffect(() => {
    if (drawer.current?.open) drawer.current.close();
  }, [location.key]);

  const brand = (
    <Link className="tb-brand" to={homeTo}>
      <span className="tb-brand-mark" aria-hidden="true">
        <Ticket size={18} />
      </span>
      <span className="tb-brand-name">TicketBox</span>
      <span className="tb-brand-label">{brandLabel}</span>
    </Link>
  );

  return (
    <div className="tb-shell tb-app" data-theme={theme} data-nav={effectiveLayout}>
      <PortalTargetProvider target={portal}>
        <a className="tb-skip-link" href="#tb-main">
          {t('ui:shell_skipToContent')}
        </a>
        <header className="tb-topbar">
          <div className="tb-topbar-inner">
            {narrow ? (
              <button
                ref={drawerTrigger}
                type="button"
                className="tb-icon-button tb-icon-button-outline"
                aria-label={t('ui:shell_openNavigation')}
                aria-controls="tb-drawer"
                onClick={() => drawer.current?.showModal()}
              >
                <MenuIcon size={18} aria-hidden="true" />
              </button>
            ) : null}
            {brand}
            {!narrow && effectiveLayout === 'top' ? (
              <nav className="tb-pill-nav" aria-label={t('ui:shell_primaryNavigation')}>
                {navigation.map((item) => (
                  <NavEntry key={item.key} item={item} location={location} variant="pill" />
                ))}
                {more.length ? (
                  <Menu
                    appearance="pill"
                    label={moreLabel}
                    heading={moreLabel}
                    active={moreActive}
                    items={more.map((item) => {
                      const Icon = item.icon;
                      return {
                        value: item.key,
                        label: item.label,
                        to: item.to,
                        current: matches(item, location),
                        icon: <Icon size={16} aria-hidden="true" />,
                        trailing: (
                          <CountBadge count={item.count} tone="info" label={item.countLabel} />
                        ),
                      };
                    })}
                  />
                ) : null}
              </nav>
            ) : null}
            <div className="tb-topbar-end">
              {utilities}
              <AccountMenu
                name={user.name}
                role={user.role}
                links={accountLinks}
                onLogout={onLogout}
              />
            </div>
          </div>
        </header>
        <div className="tb-body">
          {!narrow && effectiveLayout === 'sidebar' ? (
            <aside className="tb-sidebar">
              <nav aria-label={t('ui:shell_primaryNavigation')}>
                <ul>
                  {navigation.map((item) => (
                    <li key={item.key}>
                      <NavEntry item={item} location={location} variant="row" />
                    </li>
                  ))}
                </ul>
                {more.length ? (
                  <>
                    <p className="tb-sidebar-group">{moreLabel}</p>
                    <ul>
                      {more.map((item) => (
                        <li key={item.key}>
                          <NavEntry item={item} location={location} variant="row" />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </nav>
            </aside>
          ) : null}
          <main className="tb-main" id="tb-main" tabIndex={-1}>
            {banner}
            {children}
          </main>
        </div>
        <dialog
          ref={drawer}
          id="tb-drawer"
          className="tb-drawer"
          aria-label={t('ui:shell_primaryNavigation')}
          onClick={(event) => {
            if (event.target === event.currentTarget) drawer.current?.close();
          }}
          onClose={() => drawerTrigger.current?.focus()}
        >
          <div className="tb-drawer-panel">
            <div className="tb-drawer-head">
              {brand}
              <button
                type="button"
                className="tb-icon-button tb-icon-button-ghost"
                aria-label={t('ui:shell_closeNavigation')}
                onClick={() => drawer.current?.close()}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <nav aria-label={t('ui:shell_primaryNavigation')}>
              <ul>
                {navigation.map((item) => (
                  <li key={item.key}>
                    <NavEntry item={item} location={location} variant="row" />
                  </li>
                ))}
              </ul>
              {more.length ? (
                <>
                  <p className="tb-sidebar-group">{moreLabel}</p>
                  <ul>
                    {more.map((item) => (
                      <li key={item.key}>
                        <NavEntry item={item} location={location} variant="row" />
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </nav>
          </div>
        </dialog>
        <div className="tb-portal-root" ref={setPortal} />
      </PortalTargetProvider>
    </div>
  );
}
