import {
  BarChart3,
  Building2,
  CalendarDays,
  LayoutDashboard,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
  ArrowLeft,
} from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { OrganizationGrant } from '../../api/organizations';
import { useAuth } from '../../features/auth/AuthContext';
import { useOrganization } from '../../features/organizations/OrganizationProvider';
import { SearchableWorkspaceSelect } from '../SearchableWorkspaceSelect';
import { AppShell, type ShellNavItem } from '../ui';
import { useOrganizerNavCounts } from './useOrganizerNavCounts';
import { WorkspaceRouteBoundary } from './WorkspaceRouteBoundary';
import './OrganizerShell.css';

const reportRoutes = ['/organizer/reports', '/organizer/reconciliation', '/organizer/revenue'];
const reportViews = ['reconciliation', 'sales', 'operations', 'statements'];

/**
 * The Organizer frame: the shared AppShell with the organizer destinations (hidden without the grant),
 * live waiting counts, the organization switcher and the support banner.
 */
export function OrganizerShell() {
  const { t } = useTranslation(['shared', 'ui']);
  const { user, logout } = useAuth();
  const organization = useOrganization();
  const navigate = useNavigate();
  const location = useLocation();
  const selected = organization?.selected;
  const grants: readonly OrganizationGrant[] = selected?.grants ?? [];
  const can = (grant: OrganizationGrant) => grants.includes(grant);
  const counts = useOrganizerNavCounts(selected?.id, grants, location.pathname);
  const waiting = (count?: number) =>
    count ? t('shared:operationsWaiting', { count }) : undefined;

  const navigation: ShellNavItem[] = [
    {
      key: 'overview',
      to: '/organizer',
      end: true,
      icon: LayoutDashboard,
      label: t('ui:nav_dashboard'),
    },
    ...(can('EVENTS')
      ? [
          {
            key: 'events',
            to: '/organizer/events',
            icon: CalendarDays,
            label: t('ui:nav_events'),
            count: counts.changes,
            countTone: 'warning' as const,
            countLabel: waiting(counts.changes),
          },
        ]
      : []),
    ...(can('FINANCE')
      ? [
          { key: 'orders', to: '/organizer/orders', icon: Receipt, label: t('ui:nav_orders') },
          {
            key: 'refunds',
            to: '/organizer/refund-requests',
            icon: RotateCcw,
            label: t('ui:nav_refunds'),
            count: counts.refunds,
            countTone: 'info' as const,
            countLabel: waiting(counts.refunds),
          },
        ]
      : []),
    ...(can('EVENTS') || can('FINANCE')
      ? [
          {
            key: 'reports',
            to: '/organizer/reports',
            icon: BarChart3,
            label: t('shared:operationsReports'),
            isActive: (current: { pathname: string }) =>
              reportRoutes.some((route) => current.pathname.startsWith(route)),
          },
        ]
      : []),
  ];
  const promote: ShellNavItem[] = can('MEMBERS')
    ? [{ key: 'members', to: '/organizer/members', icon: Users, label: t('ui:nav_members') }]
    : [];
  const more: ShellNavItem[] = [
    {
      key: 'settings',
      to: '/organizer/settings',
      icon: Settings,
      label: t('shared:operationsSettings'),
    },
  ];

  const pendingSwitch = (location.state as { switchOrganization?: unknown } | null)
    ?.switchOrganization;
  useEffect(() => {
    if (typeof pendingSwitch === 'string' && pendingSwitch !== organization?.selected?.id)
      organization?.choose(pendingSwitch);
    // Once per navigation: a later switch made elsewhere must not be undone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  function chooseOrganization(id: string) {
    const destination = organization?.memberships.find((entry) => entry.id === id);
    if (!organization || !destination || id === selected?.id) return;
    // Navigate first and switch once the navigation lands (effect below): a screen with unsaved changes can
    // still block the move, and then the organization stays as it was.
    const state = { switchOrganization: id };
    const pathname = location.pathname.replace(/\/$/, '');
    const reportRoute = reportRoutes.includes(pathname);
    if (
      !reportRoute ||
      !destination.grants.some((grant) => grant === 'EVENTS' || grant === 'FINANCE')
    ) {
      navigate('/organizer', { replace: true, state });
      return;
    }
    const current =
      pathname === '/organizer/reconciliation'
        ? 'reconciliation'
        : pathname === '/organizer/revenue'
          ? 'sales'
          : new URLSearchParams(location.search).get('view');
    const view = current && reportViews.includes(current) ? current : '';
    navigate('/organizer/reports' + (view ? '?' + new URLSearchParams({ view }) : ''), {
      replace: true,
      state,
    });
  }

  const switcher = organization?.memberships.length ? (
    <div className="tb-org-switch">
      <Building2 size={17} aria-hidden="true" />
      <SearchableWorkspaceSelect
        searchLabel={t('shared:operationsOrganizationSearch')}
        noMatchLabel={t('shared:operationsOrganizationNoMatch')}
        label={t('shared:operationsLayout_toChucDangLamViec')}
        value={selected?.id ?? ''}
        onChange={chooseOrganization}
        options={organization.memberships.map(({ id, name }) => ({ value: id, label: name }))}
        disabled={organization.loading}
      />
    </div>
  ) : null;

  const banner = selected?.support ? (
    <div className="tb-support-banner" role="status">
      <span>
        <ShieldCheck size={18} aria-hidden="true" />
        <strong>{t('shared:operationsSupportBanner', { organization: selected.name })}</strong>
      </span>
      <Link to="/admin" className="tb-button tb-button-secondary tb-button-sm">
        <ArrowLeft size={16} aria-hidden="true" />
        <span>{t('shared:operationsSupportBack')}</span>
      </Link>
    </div>
  ) : undefined;

  return (
    <AppShell
      brandLabel={t('ui:shell_organizerLabel')}
      homeTo="/organizer"
      navigation={navigation}
      promote={promote}
      more={more}
      moreLabel={t('ui:shell_more')}
      banner={banner}
      utilities={
        <>
          {switcher}
          <Link
            to="/organizer/settings"
            className="tb-icon-button tb-icon-button-outline"
            aria-label={t('shared:operationsSettings')}
            title={t('shared:operationsSettings')}
          >
            <Settings size={18} aria-hidden="true" />
          </Link>
        </>
      }
      accountLinks={
        user?.role === 'ADMIN'
          ? [{ to: '/admin', label: t('shared:roleRoutes_quanTriHeThong'), icon: ShieldCheck }]
          : []
      }
      user={{ name: user?.fullName ?? '', role: t('shared:operationsLayout_nhaToChuc') }}
      onLogout={() => {
        logout();
        navigate('/');
      }}
    >
      <div key={selected?.id}>
        <WorkspaceRouteBoundary>
          <Outlet />
        </WorkspaceRouteBoundary>
      </div>
    </AppShell>
  );
}
