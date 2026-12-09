import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, CircleUserRound, Globe, LogOut, Search, Ticket } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getUnreadNotificationCount, isNotificationAccessDenied } from '../../api/notifications';
import { useAuth, type UserSummary } from '../../features/auth/AuthContext';
import { getRoleHome, getRoleHomeLabel } from '../../features/auth/roleRoutes';
import {
  buyerInformationLinks as buildBuyerInformationLinks,
  useBuyerLinks,
} from '../../features/ticket/buyerInformation';
import {
  combineQuery,
  matchCity,
  rememberSearchSplit,
  splitQuery,
  type HeaderSearchValues,
} from '../../features/discovery/headerSearch';
import { readDiscoveryFilters, writeDiscoveryFilters } from '../../features/discovery/filters';
import { useAudienceSurface, useThemePreference } from '../../hooks/useThemePreference';
import { LanguageSelect } from '../LanguageSelect';
import {
  AudBar,
  AudFooter,
  AudHeader,
  AudMasthead,
  AudThemeToggle,
  AudUtilityStrip,
  AudWordmark,
} from '../audience';
import { HeaderSearch } from './HeaderSearch';
import { useDiscoveryFacets } from '../../features/discovery/useDiscoveryFacets';
import { headerSegmentIds, segmentLabelKey } from '../../features/discovery/classification';
import './PublicLayout.css';

export function Wordmark({ to = '/', label }: { to?: string; label?: string }) {
  useTranslation();
  return (
    <AudWordmark to={to} label={label ?? translate('shared:publicLayout_trangChuTicketbox')} />
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function NotificationLabel({ count }: { count: number }) {
  return (
    <span className="notification-link-label">
      {translate('shared:publicLayout_thongBao')}
      {count > 0 ? (
        <>
          <span className="notification-badge" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
          <span className="sr-only">
            {' '}
            {translate('shared:publicLayout_thongBaoChuaDoc', { count })}
          </span>
        </>
      ) : null}
    </span>
  );
}

function WorkspaceLink({ user, close }: { user: UserSummary | null; close?: () => void }) {
  if (!user || user.role === 'AUDIENCE') return null;
  return (
    <NavLink to={getRoleHome(user.role)} onClick={close}>
      {getRoleHomeLabel(user.role)}
    </NavLink>
  );
}

function AccountMenuLinks({
  user,
  close,
  onLogout,
  unreadNotifications,
}: {
  user: UserSummary;
  close: () => void;
  onLogout: () => void;
  unreadNotifications: number;
}) {
  const location = useLocation();
  const onOrders = location.pathname.startsWith('/account/orders');
  const onProfile = location.pathname === '/account';

  return (
    <>
      <div className="public-account-profile">
        <strong>{user.fullName}</strong>
        <small>{user.email}</small>
      </div>
      {user.role === 'AUDIENCE' ? (
        <>
          <Link to="/account" aria-current={onProfile ? 'page' : undefined} onClick={close}>
            {translate('shared:publicLayout_hoSo')}
          </Link>
          <Link to="/account/orders" aria-current={onOrders ? 'page' : undefined} onClick={close}>
            {translate('shared:publicLayout_lichSuDonHang')}
          </Link>
          <NavLink to="/notifications" onClick={close}>
            <NotificationLabel count={unreadNotifications} />
          </NavLink>
        </>
      ) : (
        <WorkspaceLink user={user} close={close} />
      )}
      <button type="button" onClick={onLogout}>
        <LogOut size={17} aria-hidden="true" /> {translate('shared:publicLayout_dangXuat')}
      </button>
    </>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { dark, toggleTheme } = useThemePreference();
  const label = translate(dark ? 'shared:workspaceSwitchToLight' : 'shared:workspaceSwitchToDark');
  return <AudThemeToggle dark={dark} label={label} onToggle={toggleTheme} className={className} />;
}

function BrowseRow({ current }: { current: URLSearchParams | null }) {
  const activeSegment = current ? readDiscoveryFilters(current).segment : null;
  const onlySegment =
    current !== null &&
    [...current.keys()].every((key) => ['segment', 'category', 'page'].includes(key));
  const links = [
    {
      id: 'all',
      label: translate('shared:browse_allEvents'),
      params: {} as Record<string, string>,
    },
    ...headerSegmentIds.map((id) => ({
      id,
      label: translate(segmentLabelKey(id)),
      params: { segment: id } as Record<string, string>,
    })),
  ];
  return (
    <nav className="public-browse page-width" aria-label={translate('shared:browse_label')}>
      <ul>
        {links.map((link) => {
          const params = new URLSearchParams(link.params);
          const active =
            current !== null &&
            (link.id === 'all'
              ? [...current.keys()].filter((key) => key !== 'page').length === 0
              : onlySegment && activeSegment === link.id);
          return (
            <li key={link.id}>
              <Link
                to={{ pathname: '/events', search: params.toString() }}
                aria-current={active ? 'page' : undefined}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

type Disclosure = 'account' | 'search';

function PublicHeader({
  user,
  loading,
  unreadNotifications,
  logout,
}: {
  user: UserSummary | null;
  loading: boolean;
  unreadNotifications: number;
  logout: () => void;
}) {
  useTranslation();
  const [open, setOpen] = useState<Disclosure | null>(null);
  const header = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>();
  const searchInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const canBrowseCatalogue = !user || user.role === 'AUDIENCE' || user.role === 'ORGANIZER';
  const isAudience = user?.role === 'AUDIENCE';
  const onCatalogue = location.pathname === '/events' || location.pathname === '/events/';
  const catalogParams = new URLSearchParams(onCatalogue ? location.search : '');
  const catalogFilters = readDiscoveryFilters(catalogParams);
  const facets = useDiscoveryFacets();
  const initialSearch: HeaderSearchValues = {
    ...splitQuery(catalogFilters.q),
    ...(catalogFilters.city ? { where: catalogFilters.city } : {}),
    date: catalogFilters.date,
    from: catalogFilters.from,
    to: catalogFilters.to,
  };

  useEffect(() => {
    setOpen(null);
  }, [location.key]);

  // Sticky page parts and anchor scrolling sit just below the header, whatever its height.
  useLayoutEffect(() => {
    const element = header.current;
    if (!element) return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty('--public-header-height', `${element.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(publish);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    if (open === 'search') searchInput.current?.focus();

    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(null);
      trigger.current?.focus();
    }

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(null);
    }

    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', dismissOutside);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', dismissOutside);
    };
  }, [open]);

  function toggle(next: Disclosure, button: HTMLButtonElement) {
    trigger.current = button;
    setOpen((current) => (current === next ? null : next));
  }

  function close() {
    setOpen(null);
  }

  function search(values: HeaderSearchValues) {
    // A known city becomes the city filter; anything else (a venue) is matched as text.
    const city = matchCity(values.where, facets.cities);
    const q = combineQuery(values.what, city ? '' : values.where);
    rememberSearchSplit({ what: values.what, where: city ? '' : values.where });
    const params = writeDiscoveryFilters(catalogParams, {
      q,
      city: city ?? '',
      date: values.date,
      from: values.from,
      to: values.to,
    });
    close();
    navigate({ pathname: '/events', search: params.toString(), hash: '#discover-concerts' });
  }

  function openEvent(href: string) {
    close();
    navigate(href);
  }

  const accountMenu = (
    <div className="public-account">
      <button
        className="public-header-action public-account-trigger"
        type="button"
        aria-label={translate('shared:publicLayout_moMenuTaiKhoan')}
        aria-expanded={open === 'account'}
        aria-controls={open === 'account' ? 'public-account-panel' : undefined}
        aria-describedby={unreadNotifications > 0 ? 'public-unread-notifications' : undefined}
        onClick={(event) => toggle('account', event.currentTarget)}
      >
        {user ? (
          <span className="public-account-initials" aria-hidden="true">
            {initials(user.fullName)}
          </span>
        ) : (
          <CircleUserRound size={22} aria-hidden="true" />
        )}
        <span className="public-account-name">
          {user?.fullName ?? translate('shared:publicLayout_dangNhap')}
        </span>
        <ChevronDown className="public-account-chevron" size={16} aria-hidden="true" />
        {unreadNotifications > 0 ? (
          <>
            <span className="notification-badge" aria-hidden="true">
              {unreadNotifications > 99 ? '99+' : unreadNotifications}
            </span>
            <span className="sr-only" id="public-unread-notifications">
              {translate('shared:publicLayout_thongBaoChuaDoc', {
                count: unreadNotifications,
              })}
            </span>
          </>
        ) : null}
      </button>
      {open === 'account' ? (
        <div id="public-account-panel" className="public-account-panel public-menu-links">
          {user ? (
            <AccountMenuLinks
              user={user}
              close={close}
              onLogout={logout}
              unreadNotifications={unreadNotifications}
            />
          ) : !loading ? (
            <>
              <Link to="/login" onClick={close}>
                {translate('shared:publicLayout_dangNhap')}
              </Link>
              <Link to="/register" onClick={close}>
                {translate('shared:publicLayout_taoTaiKhoan')}
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <AudMasthead>
      <AudUtilityStrip
        start={
          <span className="aud-strip-language">
            <Globe size={16} aria-hidden="true" />
            <LanguageSelect compact />
          </span>
        }
        end={
          <>
            {canBrowseCatalogue ? (
              <Link to="/events" className="aud-strip-link aud-strip-browse">
                {translate('shared:publicLayout_khamPhaSuKien')}
              </Link>
            ) : null}
            <ThemeToggle />
          </>
        }
      />
      <AudHeader
        ref={header}
        brand={<Wordmark to={getRoleHome(user?.role)} label={getRoleHomeLabel(user?.role)} />}
        nav={canBrowseCatalogue ? <BrowseRow current={onCatalogue ? catalogParams : null} /> : null}
        actions={
          <>
            {canBrowseCatalogue ? (
              <button
                className="public-header-action public-search-trigger"
                type="button"
                aria-label={translate('shared:publicLayout_timSuKien')}
                aria-expanded={open === 'search'}
                aria-controls="public-header-search"
                onClick={(event) => toggle('search', event.currentTarget)}
              >
                <Search size={20} aria-hidden="true" />
              </button>
            ) : null}
            {user ? (
              <nav
                className={isAudience ? 'public-main-nav' : 'public-main-nav public-workspace-nav'}
                aria-label={translate('shared:publicLayout_dieuHuongChinh')}
              >
                {isAudience ? (
                  <NavLink to="/my-tickets" aria-label={translate('shared:publicLayout_veCuaToi')}>
                    <Ticket size={20} aria-hidden="true" />
                    <span className="public-wallet-label">
                      {translate('shared:publicLayout_veCuaToi')}
                    </span>
                    <span className="public-wallet-short-label" aria-hidden="true">
                      {translate('shared:publicLayout_veNgan')}
                    </span>
                  </NavLink>
                ) : (
                  <WorkspaceLink user={user} />
                )}
              </nav>
            ) : null}
            {accountMenu}
          </>
        }
        search={
          canBrowseCatalogue ? (
            <div
              id="public-header-search"
              className="public-search-panel"
              data-open={open === 'search'}
            >
              <HeaderSearch
                key={JSON.stringify(initialSearch)}
                initial={initialSearch}
                inputRef={searchInput}
                onSearch={search}
                onOpenEvent={openEvent}
              />
            </div>
          ) : null
        }
      />
    </AudMasthead>
  );
}

export type PublicLayoutContext = {
  refreshUnreadNotifications: () => void;
  clearUnreadNotifications: () => void;
  /** The booking bar's middle slot; booking pages portal their heading, steps and timer into it. */
  barSlot?: HTMLElement | null;
};

export function PublicLayout() {
  useTranslation();
  useAudienceSurface();
  const { user, token, loading, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const path = location.pathname.replace(/\/$/, '');
  const isBookingFlow =
    /^\/(?:concerts\/[^/]+|events\/[^/]+\/performances\/[^/]+)\/(waiting-room|seats)$/.test(path) ||
    /^\/events\/[^/]+(?:\/performances\/[^/]+)?\/tickets$/.test(path) ||
    /^\/orders\/[^/]+\/confirmation$/.test(path) ||
    ['/checkout', '/booking-confirmation', '/payment/result'].includes(path);

  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const stage = /\/waiting-room$/.test(path);

  const audienceId = user?.role === 'AUDIENCE' && !loading ? user.id : null;
  const notificationSession = useMemo(
    () => (audienceId && token ? { audienceId, token } : null),
    [audienceId, token],
  );
  const [unreadResult, setUnreadResult] = useState<{
    session: typeof notificationSession;
    count: number;
  }>();
  const unreadRequest = useRef<AbortController>();
  const unreadNotifications =
    unreadResult?.session === notificationSession ? unreadResult.count : 0;

  const refreshUnreadNotifications = useCallback(() => {
    if (!notificationSession) return;
    unreadRequest.current?.abort();
    const controller = new AbortController();
    unreadRequest.current = controller;

    void getUnreadNotificationCount(controller.signal)
      .then(({ count }) => {
        if (!controller.signal.aborted) setUnreadResult({ session: notificationSession, count });
      })
      .catch((error) => {
        if (!controller.signal.aborted && isNotificationAccessDenied(error))
          setUnreadResult(undefined);
      });
  }, [notificationSession]);

  const clearUnreadNotifications = useCallback(() => {
    unreadRequest.current?.abort();
    setUnreadResult(undefined);
  }, []);

  useEffect(() => {
    refreshUnreadNotifications();
    return () => unreadRequest.current?.abort();
  }, [refreshUnreadNotifications]);

  function logOut() {
    clearUnreadNotifications();
    logout();
    navigate('/');
  }

  return (
    <div
      className={isBookingFlow ? 'site-shell aud-shell' : 'site-shell aud-shell public-shell'}
      data-stage={stage || undefined}
    >
      <a className="skip-link" href="#main-content">
        {translate('shared:publicLayout_boQuaDenNoiDung')}
      </a>
      {isBookingFlow ? (
        <AudBar
          as="div"
          width="checkout"
          tone={stage ? 'dark' : undefined}
          middle={<div className="aud-bar-slot" ref={setBarSlot} />}
          brand={<Wordmark to={getRoleHome(user?.role)} label={getRoleHomeLabel(user?.role)} />}
          actions={
            <>
              <LanguageSelect compact />
              <ThemeToggle />
            </>
          }
        />
      ) : (
        <PublicHeader
          user={user}
          loading={loading}
          unreadNotifications={unreadNotifications}
          logout={logOut}
        />
      )}
      <main id="main-content" tabIndex={-1}>
        <div key={location.pathname} className="route-transition">
          <Outlet
            context={
              {
                refreshUnreadNotifications,
                clearUnreadNotifications,
                barSlot,
              } satisfies PublicLayoutContext
            }
          />
        </div>
      </main>
      {!isBookingFlow ? <Footer user={user} /> : null}
    </div>
  );
}

function Footer({ user }: { user: UserSummary | null }) {
  const buyerInformationLinks = buildBuyerInformationLinks(useBuyerLinks());
  const canBrowse = !user || user.role === 'AUDIENCE' || user.role === 'ORGANIZER';
  const hasLinks = canBrowse || buyerInformationLinks.length > 0 || user?.role === 'AUDIENCE';

  return (
    <AudFooter
      label={translate('shared:publicLayout_dieuHuongCuoiTrang')}
      brand={<Wordmark to={getRoleHome(user?.role)} label={getRoleHomeLabel(user?.role)} />}
      legal={'© 2026 TicketBox Vietnam'}
      links={
        hasLinks ? (
          <>
            {canBrowse ? (
              <li>
                <Link to="/events">{translate('shared:publicLayout_khamPhaSuKien')}</Link>
              </li>
            ) : null}
            {user?.role === 'AUDIENCE' ? (
              <>
                <li>
                  <Link to="/account/orders">{translate('shared:publicLayout_lichSuDonHang')}</Link>
                </li>
                <li>
                  <Link to="/my-tickets">{translate('shared:publicLayout_veCuaToi')}</Link>
                </li>
              </>
            ) : null}
            {!user ? (
              <>
                <li>
                  <Link to="/login">{translate('shared:publicLayout_dangNhap')}</Link>
                </li>
                <li>
                  <Link to="/register">{translate('shared:publicLayout_taoTaiKhoan')}</Link>
                </li>
              </>
            ) : null}
            {buyerInformationLinks.map(({ label, url }) => (
              <li key={label}>
                <a href={url} target="_blank" rel="noreferrer">
                  {translate(label)}
                </a>
              </li>
            ))}
          </>
        ) : null
      }
    />
  );
}
