import { currentLanguage, languages, selectLanguage, translate, type Language } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useOrganization } from '../../features/organizations/OrganizationProvider';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import {
  ChevronDown,
  ClipboardCheck,
  FileClock,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, type UserSummary } from '../../features/auth/AuthContext';
import { Logo } from './PublicLayout';
import { WorkspaceSelect } from '../WorkspaceSelect';
import { SearchableWorkspaceSelect } from '../SearchableWorkspaceSelect';
import { WorkspaceRouteBoundary } from './WorkspaceRouteBoundary';
import { useThemePreference } from '../../hooks/useThemePreference';

type NavigationItem = {
  to: string;
  label: string;
  icon: typeof ClipboardCheck;
  end?: boolean;
};

const drawerQuery = '(max-width: 1150px)';

function subscribeToDrawerWidth(onChange: () => void) {
  const query = window.matchMedia(drawerQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function usesDrawer() {
  return window.matchMedia(drawerQuery).matches;
}

const staffNavigation: NavigationItem[] = [
  {
    to: '/staff',
    get label() {
      return translate('shared:operationsLayout_caLamViec');
    },
    icon: ClipboardCheck,
    end: true,
  },
  {
    to: '/staff/check-in',
    get label() {
      return translate('shared:operationsLayout_quetQr');
    },
    icon: ScanLine,
  },
  {
    to: '/staff/guests',
    get label() {
      return translate('shared:operationsLayout_traKhach');
    },
    icon: Users,
  },
  {
    to: '/staff/history',
    get label() {
      return translate('shared:operationsLayout_lichSuVaoCong');
    },
    icon: FileClock,
  },
];

function isPlainLinkClick(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  );
}

function roleLabel(role: UserSummary['role']) {
  if (role === 'ADMIN') return translate('shared:operationsLayout_quanTriVien');
  if (role === 'ORGANIZER') return translate('shared:operationsLayout_nhaToChuc');
  return translate('shared:operationsLayout_nhanVienCong');
}

/** The staff (gate) workspace frame. Organizers and admins use OrganizerShell and AdminShell. */
export function OperationsLayout() {
  useTranslation();
  const { user, logout } = useAuth();
  const organization = useOrganization();
  const navigate = useNavigate();
  const location = useLocation();
  const narrow = useSyncExternalStore(subscribeToDrawerWidth, usesDrawer);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { theme, dark, toggleTheme: switchTheme } = useThemePreference();
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const [home, ...navigation] = staffNavigation;
  const workspaceLabel = translate('shared:operationsLayout_banSoatVe');
  const navigationLabel = translate('shared:operationsLayout_dieuHuongNhanVien');
  const themeAction = translate(
    dark ? 'shared:workspaceSwitchToLight' : 'shared:workspaceSwitchToDark',
  );
  const logoutLabel = translate('shared:operationsLayout_dangXuat');
  const organizerId = organization?.selected?.id;

  useEffect(() => {
    drawer.current?.close();
  }, [location.key, organizerId]);

  useLayoutEffect(() => {
    if (!narrow) setDrawerOpen(false);
  }, [narrow]);

  function closeDrawer() {
    drawer.current?.close();
  }

  function openDrawer() {
    drawer.current?.showModal();
    setDrawerOpen(true);
  }

  function logOut() {
    logout();
    navigate('/');
  }

  function closeDrawerOnNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (isPlainLinkClick(event)) closeDrawer();
  }

  const staffPerformance = new URLSearchParams(location.search).get('performance');

  function navigationLink(item: NavigationItem) {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={
          item.to !== '/staff' && staffPerformance
            ? { pathname: item.to, search: `?performance=${encodeURIComponent(staffPerformance)}` }
            : item.to
        }
        end={item.end}
        onClick={closeDrawerOnNavigation}
      >
        <Icon aria-hidden size={18} strokeWidth={1.8} />
        <span className="operations-sidebar-label">{item.label}</span>
      </NavLink>
    );
  }

  const primarySidebar = (
    <aside id="operations-primary-navigation" className="operations-sidebar">
      <div className="operations-brand">
        <div className="operations-brand-copy">
          <Logo to="/staff" label={workspaceLabel} />
          <span className="operations-sidebar-label">{workspaceLabel}</span>
        </div>
      </div>
      <nav className="operations-nav" aria-label={navigationLabel}>
        {navigationLink(home)}
        {navigation.map((item) => navigationLink(item))}
      </nav>
      <div className="operations-sidebar-footer">
        <button type="button" onClick={logOut}>
          <LogOut aria-hidden size={17} />
          <span className="operations-sidebar-label">{logoutLabel}</span>
        </button>
      </div>
    </aside>
  );

  return (
    <div className="operations-shell" data-theme={theme}>
      {narrow ? (
        <dialog
          ref={drawer}
          id="operations-navigation-drawer"
          className="operations-navigation-drawer"
          aria-label={navigationLabel}
          onClose={() => {
            setDrawerOpen(false);
            drawerTrigger.current?.focus();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDrawer();
          }}
        >
          <button
            className="operations-navigation-close"
            type="button"
            aria-label={translate('shared:operationsLayout_dongDieuHuong')}
            onClick={closeDrawer}
          >
            <X aria-hidden size={20} />
          </button>
          {primarySidebar}
        </dialog>
      ) : (
        primarySidebar
      )}

      <div className="operations-main">
        <header className="operations-topbar">
          <button
            ref={drawerTrigger}
            className="operations-menu-button"
            type="button"
            aria-label={translate('shared:operationsLayout_moDieuHuong')}
            aria-expanded={narrow && drawerOpen}
            aria-controls={narrow ? 'operations-navigation-drawer' : undefined}
            onClick={openDrawer}
          >
            <Menu aria-hidden size={20} />
          </button>
          <div className="operations-context organization-context">
            {organization?.memberships.length ? (
              <SearchableWorkspaceSelect
                className="operations-organization-select"
                searchLabel={translate('shared:operationsOrganizationSearch')}
                noMatchLabel={translate('shared:operationsOrganizationNoMatch')}
                label={translate('shared:operationsLayout_toChucDangLamViec')}
                value={organization.selected?.id ?? ''}
                onChange={(id) => {
                  const destination = organization.memberships.find((entry) => entry.id === id);
                  if (!destination || id === organization.selected?.id) return;
                  organization.choose(id);
                  navigate('/staff', { replace: true });
                }}
                options={organization.memberships.map(({ id, name }) => ({
                  value: id,
                  label: name,
                }))}
                disabled={organization.loading}
              />
            ) : (
              <strong>TicketBox Vietnam</strong>
            )}
          </div>
          <div className="operations-account">
            <div className="operations-preferences">
              <WorkspaceSelect
                className="operations-language-select"
                label={translate('language')}
                value={currentLanguage()}
                onChange={(language) => void selectLanguage(language as Language)}
                options={languages.map(({ code, name }) => ({
                  value: code,
                  label: name,
                  lang: code,
                }))}
              />
              <button
                type="button"
                className="operations-theme-toggle"
                aria-label={themeAction}
                title={themeAction}
                onClick={switchTheme}
              >
                {dark ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
              </button>
            </div>
            <button
              type="button"
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen((value) => !value)}
            >
              <span className="operations-avatar">{user?.fullName.slice(0, 2).toUpperCase()}</span>
              <span>
                <strong>{user?.fullName}</strong>
                <small>{user ? roleLabel(user.role) : ''}</small>
              </span>
              <ChevronDown aria-hidden="true" size={16} />
            </button>
            {accountOpen ? (
              <div className="operations-account-menu">
                <Link
                  className="internal-profile-link"
                  to="/staff"
                  onClick={() => setAccountOpen(false)}
                >
                  <Settings aria-hidden="true" size={16} />
                  {translate('shared:operationsLayout_veTongQuan')}
                </Link>
                <button type="button" className="operations-danger-menu-item" onClick={logOut}>
                  <LogOut aria-hidden="true" size={16} />
                  {translate('shared:operationsLayout_dangXuat')}
                </button>
              </div>
            ) : null}
          </div>
        </header>
        <main className="operations-content">
          <div
            key={`${location.pathname}:${organization?.selected?.id ?? ''}`}
            className="route-transition"
          >
            <WorkspaceRouteBoundary>
              <Outlet />
            </WorkspaceRouteBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
