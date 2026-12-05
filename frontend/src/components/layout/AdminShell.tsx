import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  Receipt,
  RotateCcw,
  Settings,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate, type Location } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';
import { useAdminQueueCounts } from '../../pages/admin/useAdminQueueCounts';
import { AppShell, type ShellNavItem } from '../ui';
import { WorkspaceRouteBoundary } from './WorkspaceRouteBoundary';

const isSupport = (location: Location) => new URLSearchParams(location.search).has('support');

/** The redesigned Admin frame: AppShell with the admin destinations and live queue counts. */
export function AdminShell() {
  const { t } = useTranslation(['shared', 'ui']);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const counts = useAdminQueueCounts(true, location.pathname);
  const waiting = (count?: number) =>
    count ? t('shared:operationsWaiting', { count }) : undefined;

  const navigation: ShellNavItem[] = [
    {
      key: 'overview',
      to: '/admin',
      end: true,
      icon: LayoutDashboard,
      label: t('ui:nav_dashboard'),
    },
    { key: 'events', to: '/admin/events', icon: CalendarDays, label: t('ui:nav_events') },
    {
      key: 'review',
      to: '/admin/event-review',
      icon: ClipboardCheck,
      label: t('ui:nav_reviews'),
      count: counts.review,
      countTone: 'warning',
      countLabel: waiting(counts.review),
    },
    {
      key: 'live',
      to: '/admin/performance-operations',
      icon: Gauge,
      label: t('ui:nav_live'),
    },
    {
      key: 'orders',
      to: '/admin/orders',
      icon: Receipt,
      label: t('ui:nav_orders'),
      isActive: (current) => current.pathname.startsWith('/admin/orders') && !isSupport(current),
    },
    {
      key: 'support',
      to: '/admin/orders?support=UNKNOWN_PAYMENT',
      icon: LifeBuoy,
      label: t('ui:nav_support'),
      count: counts.support,
      countTone: 'danger',
      countLabel: waiting(counts.support),
      isActive: (current) => current.pathname === '/admin/orders' && isSupport(current),
    },
  ];
  // Shown on the top bar when there is room, otherwise in More (and always in the sidebar's second group).
  const promote: ShellNavItem[] = [
    {
      key: 'refunds',
      to: '/admin/refund-requests',
      icon: RotateCcw,
      label: t('shared:operationsRefundRequests'),
      count: counts.refunds,
      countTone: 'info',
      countLabel: waiting(counts.refunds),
    },
    { key: 'reports', to: '/admin/reports', icon: BarChart3, label: t('shared:operationsReports') },
    {
      key: 'organizations',
      to: '/admin/organizations',
      icon: Building2,
      label: t('shared:operationsLayout_toChuc'),
    },
    {
      key: 'users',
      to: '/admin/users',
      icon: Users,
      label: t('shared:operationsLayout_nguoiDung'),
    },
  ];
  const more: ShellNavItem[] = [
    {
      key: 'notifications',
      to: '/admin/notifications',
      icon: Bell,
      label: t('shared:operationsLayout_thongBao'),
    },
    {
      key: 'settings',
      to: '/admin/settings',
      icon: Settings,
      label: t('shared:operationsSettings'),
    },
  ];

  return (
    <AppShell
      brandLabel={t('ui:shell_adminLabel')}
      homeTo="/admin"
      navigation={navigation}
      promoteReserve={2}
      promote={promote}
      more={more}
      moreLabel={t('ui:shell_more')}
      utilities={
        <Link
          to="/admin/settings"
          className="tb-icon-button tb-icon-button-outline"
          aria-label={t('shared:operationsSettings')}
          title={t('shared:operationsSettings')}
        >
          <Settings size={18} aria-hidden="true" />
        </Link>
      }
      user={{ name: user?.fullName ?? '', role: t('shared:operationsLayout_quanTriVien') }}
      onLogout={() => {
        logout();
        navigate('/');
      }}
    >
      <WorkspaceRouteBoundary>
        <Outlet />
      </WorkspaceRouteBoundary>
    </AppShell>
  );
}
