import { EventDetailPage } from '../pages/public/EventDetailPage';
import { useTranslation } from 'react-i18next';
import {
  OrganizationProvider,
  RequireOrganizationGrant,
  RequireOrganizationMembership,
} from '../features/organizations/OrganizationProvider';
import { useLayoutEffect } from 'react';
import { lazyNamed } from './lazyNamed';
import { OrganizerEventRedirect } from './OrganizerEventRedirect';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { OperationsLayout } from '../components/layout/OperationsLayout';
import { AdminShell } from '../components/layout/AdminShell';
import { OrganizerShell } from '../components/layout/OrganizerShell';
import { PublicLayout } from '../components/layout/PublicLayout';
import { ToastProvider } from '../components/feedback/ToastProvider';
import { AuthProvider } from '../features/auth/AuthContext';
import { CatalogueRoute, ProtectedRoute } from '../features/auth/ProtectedRoute';
import {
  BookingConfirmationPage,
  OrderConfirmationPage,
} from '../pages/customer/BookingConfirmationPage';
import { CheckoutPage } from '../pages/customer/CheckoutPage';
import { MyTicketsPage } from '../pages/customer/MyTicketsPage';
import { NotificationsPage } from '../pages/customer/NotificationsPage';
import { PaymentResultPage } from '../pages/customer/PaymentResultPage';
import { LegacyProfileRedirect, ProfilePage } from '../pages/customer/ProfilePage';
import { OrderDetailPage } from '../pages/customer/OrderDetailPage';
import { TicketDetailPage } from '../pages/customer/TicketDetailPage';
import { TransferOfferPage } from '../pages/customer/TransferOfferPage';
import { EventOptionsPage } from '../pages/customer/EventOptionsPage';
import '../pages/public/Performances.css';
import { TicketSelectionPage } from '../pages/customer/TicketSelectionPage';
import { WaitingRoomPage } from '../pages/customer/WaitingRoomPage';
import EventCataloguePage from '../pages/public/EventCataloguePage';
import { HomePage } from '../pages/public/HomePage';
import { LoginPage } from '../pages/public/LoginPage';
import { NotFoundPage } from '../pages/public/NotFoundPage';
import { RequestPasswordResetPage, ResetPasswordPage } from '../pages/public/PasswordRecoveryPage';
import { RegisterPage } from '../pages/public/RegisterPage';
import {
  OrganizerApplicationPage,
  OrganizerActivationPage,
} from '../pages/public/OrganizerAccessPages';

// Admin and Organizer workspace pages load on demand, so buyer pages do not
// download them. OperationsLayout shows their loading and failure states.
const StaffOverviewPage = lazyNamed(
  () => import('../pages/staff/StaffOverviewPage'),
  'StaffOverviewPage',
);
const StaffCheckInPage = lazyNamed(
  () => import('../pages/staff/StaffCheckInPage'),
  'StaffCheckInPage',
);
const StaffGuestsPage = lazyNamed(
  () => import('../pages/staff/StaffGuestsPage'),
  'StaffGuestsPage',
);
const StaffHistoryPage = lazyNamed(
  () => import('../pages/staff/StaffHistoryPage'),
  'StaffHistoryPage',
);
const PerformanceOperationsPage = lazyNamed(
  () => import('../pages/admin/PerformanceOperationsPage'),
  'PerformanceOperationsPage',
);
const NewPerformanceEventPage = lazyNamed(
  () => import('../pages/organizer/PerformanceEventsPage'),
  'NewPerformanceEventPage',
);
const PerformanceEventAccess = lazyNamed(
  () => import('../pages/organizer/PerformanceEventsPage'),
  'PerformanceEventAccess',
);
const PerformanceEventPage = lazyNamed(
  () => import('../pages/organizer/PerformanceEventsPage'),
  'PerformanceEventPage',
);
const ConcertDirectoryPage = lazyNamed(
  () => import('../pages/operations/ConcertDirectoryPage'),
  'ConcertDirectoryPage',
);
const AdminEventsPage = lazyNamed(
  () => import('../pages/admin/AdminEventsPage'),
  'AdminEventsPage',
);
const AdminEventWorkspacePage = lazyNamed(
  () => import('../pages/admin/AdminEventWorkspacePage'),
  'AdminEventWorkspacePage',
);
const AdminCreateEventPage = lazyNamed(
  () => import('../pages/admin/AdminCreateEventPage'),
  'AdminCreateEventPage',
);
const AdminSettingsPage = lazyNamed(
  () => import('../pages/admin/AdminSettingsPage'),
  'AdminSettingsPage',
);
const OperationsReportsPage = lazyNamed(
  () => import('../pages/operations/OperationsReportsPage'),
  'OperationsReportsPage',
);
const AdminRefundRequestsPage = lazyNamed(
  () => import('../pages/admin/AdminRefundRequestsPage'),
  'AdminRefundRequestsPage',
);
const RefundRequestsPage = lazyNamed(
  () => import('../pages/organizer/RefundRequestsPage'),
  'RefundRequestsPage',
);
const ReconciliationPage = lazyNamed(
  () => import('../pages/organizer/ReconciliationPage'),
  'ReconciliationPage',
);
const AdminOrganizationsPage = lazyNamed(
  () => import('../pages/admin/AdminOrganizationsPage'),
  'AdminOrganizationsPage',
);
const OrganizationMembersPage = lazyNamed(
  () => import('../pages/organizer/OrganizationMembersPage'),
  'OrganizationMembersPage',
);
const OrganizationSettingsPage = lazyNamed(
  () => import('../pages/organizer/OrganizationSettingsPage'),
  'OrganizationSettingsPage',
);
const AdminNotificationsPage = lazyNamed(
  () => import('../pages/admin/AdminNotificationsPage'),
  'AdminNotificationsPage',
);
const AdminOrganizationDetailPage = lazyNamed(
  () => import('../pages/admin/AdminOrganizationDetailPage'),
  'AdminOrganizationDetailPage',
);
const AdminReportsPage = lazyNamed(
  () => import('../pages/admin/reports/AdminReportsPage'),
  'AdminReportsPage',
);
const AdminOrderPage = lazyNamed(
  () => import('../pages/admin/orders/AdminOrderPage'),
  'AdminOrderPage',
);
const AdminOrdersPage = lazyNamed(
  () => import('../pages/admin/AdminOrdersPage'),
  'AdminOrdersPage',
);
const OrganizerOrderList = lazyNamed(
  () => import('../pages/organizer/orders/OrganizerOrderList'),
  'OrganizerOrderList',
);
const OrganizerOrderPage = lazyNamed(
  () => import('../pages/organizer/orders/OrganizerOrderPage'),
  'OrganizerOrderPage',
);
const AdminOverviewPage = lazyNamed(
  () => import('../pages/admin/AdminOverviewPage'),
  'AdminOverviewPage',
);
const AdminPublicationQueuePage = lazyNamed(
  () => import('../pages/admin/AdminPublicationQueuePage'),
  'AdminPublicationQueuePage',
);
const AdminUsersPage = lazyNamed(() => import('../pages/admin/AdminUsersPage'), 'AdminUsersPage');
const DesignSystemPage = lazyNamed(
  () => import('../pages/admin/DesignSystemPage'),
  'DesignSystemPage',
);
const OrganizerOverviewPage = lazyNamed(
  () => import('../pages/organizer/OrganizerOverviewPage'),
  'OrganizerOverviewPage',
);

const audiencePage = (page: React.ReactNode) => (
  <ProtectedRoute allowedRoles={['AUDIENCE']} redirectUnauthorized>
    {page}
  </ProtectedRoute>
);

/** Legacy concert links keep working: a concert id is also its event id (ADR 0003). */
function ConcertRedirect() {
  const { id = '' } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: '/events/' + encodeURIComponent(id), search, hash }} />;
}

/** The earlier seat routes now land on Choose tickets. */
function SeatsRedirect() {
  const { id = '', eventId } = useParams();
  const { search, hash } = useLocation();
  const pathname = eventId
    ? '/events/' +
      encodeURIComponent(eventId) +
      '/performances/' +
      encodeURIComponent(id) +
      '/tickets'
    : '/events/' + encodeURIComponent(id) + '/tickets';
  return <Navigate replace to={{ pathname, search, hash }} />;
}

const cataloguePage = (page: React.ReactNode) => <CatalogueRoute>{page}</CatalogueRoute>;

export function App() {
  useTranslation();
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={cataloguePage(<HomePage />)} />
              <Route path="/events" element={cataloguePage(<EventCataloguePage />)} />
              <Route path="/events/:eventId" element={cataloguePage(<EventDetailPage />)} />
              <Route
                path="/events/:eventId/performances/:id/waiting-room"
                element={audiencePage(<WaitingRoomPage />)}
              />
              <Route
                path="/events/:eventId/performances/:id/tickets"
                element={audiencePage(<TicketSelectionPage />)}
              />
              <Route path="/events/:eventId/performances/:id/seats" element={<SeatsRedirect />} />
              <Route
                path="/events/:eventId/tickets"
                element={audiencePage(<TicketSelectionPage />)}
              />
              <Route path="/concerts/:id" element={cataloguePage(<ConcertRedirect />)} />
              <Route
                path="/concerts/:id/waiting-room"
                element={audiencePage(<WaitingRoomPage />)}
              />
              <Route path="/concerts/:id/seats" element={<SeatsRedirect />} />
              <Route path="/checkout" element={audiencePage(<CheckoutPage />)} />
              <Route
                path="/booking-confirmation"
                element={audiencePage(<BookingConfirmationPage />)}
              />
              <Route
                path="/orders/:orderId/confirmation"
                element={audiencePage(<OrderConfirmationPage />)}
              />
              <Route path="/payment/result" element={audiencePage(<PaymentResultPage />)} />
              <Route path="/my-tickets" element={audiencePage(<MyTicketsPage />)} />
              <Route path="/notifications" element={audiencePage(<NotificationsPage />)} />
              <Route
                path="/my-tickets/transfers/:transferId"
                element={audiencePage(<TransferOfferPage />)}
              />
              <Route
                path="/my-tickets/events/:eventId/options"
                element={audiencePage(<EventOptionsPage />)}
              />
              <Route path="/my-tickets/:ticketId" element={audiencePage(<TicketDetailPage />)} />
              <Route path="/profile" element={<LegacyProfileRedirect />} />
              <Route path="/account" element={audiencePage(<ProfilePage />)} />
              <Route
                path="/account/orders"
                element={audiencePage(<ProfilePage section="orders" />)}
              />
              <Route path="/account/orders/:orderId" element={audiencePage(<OrderDetailPage />)} />
              <Route
                path="/account/security"
                element={audiencePage(<ProfilePage section="security" />)}
              />
              <Route
                path="/account/preferences"
                element={audiencePage(<ProfilePage section="preferences" />)}
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<RequestPasswordResetPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/partner/apply" element={<OrganizerApplicationPage />} />
            <Route path="/partner/activate" element={<OrganizerActivationPage />} />
            {/* Admin pages migrated to the redesigned shell (docs/design/README.md). The rest stay on
                OperationsLayout below until their migration wave. */}
            <Route
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminShell />
                </ProtectedRoute>
              }
            >
              <Route path="/admin" element={<AdminOverviewPage />} />
              <Route path="/admin/events" element={<AdminEventsPage />} />
              <Route path="/admin/events/:eventId" element={<AdminEventWorkspacePage />} />
              <Route path="/admin/orders" element={<AdminOrdersPage />} />
              <Route path="/admin/orders/:id" element={<AdminOrderPage />} />
              <Route path="/admin/refund-requests" element={<AdminRefundRequestsPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
              <Route path="/admin/notifications" element={<AdminNotificationsPage />} />
              <Route path="/admin/organizations" element={<AdminOrganizationsPage />} />
              <Route
                path="/admin/organizations/:organizationId"
                element={<AdminOrganizationDetailPage />}
              />
              <Route path="/admin/reports" element={<AdminReportsPage />} />
              <Route path="/admin/event-review" element={<AdminPublicationQueuePage />} />
              <Route path="/admin/performance-operations" element={<PerformanceOperationsPage />} />
              <Route path="/admin/events/new" element={<AdminCreateEventPage />} />
              <Route
                path="/admin/support"
                element={<Navigate to="/admin/orders?support=UNKNOWN_PAYMENT" replace />}
              />
              <Route
                path="/admin/reconciliation"
                element={<Navigate to="/admin/reports?view=reconciliation" replace />}
              />
              <Route path="/admin/concerts" element={<Navigate to="/admin/events" replace />} />
              <Route path="/admin/concerts/:id" element={<Navigate to="/admin/events" replace />} />
              <Route path="/admin/ticket-types" element={<Navigate to="/admin/events" replace />} />
              <Route path="/admin/guests" element={<Navigate to="/admin/events" replace />} />
              <Route path="/admin/artist-bio" element={<Navigate to="/admin/events" replace />} />
              <Route path="/admin/batch-logs" element={<Navigate to="/admin/events" replace />} />
              <Route path="/admin/design-system" element={<DesignSystemPage />} />
            </Route>
            <Route
              path="/organizer"
              element={
                <ProtectedRoute allowedRoles={['ORGANIZER', 'ADMIN']} redirectUnauthorized>
                  <OrganizationProvider>
                    <RequireOrganizationMembership>
                      <OrganizerShell />
                    </RequireOrganizationMembership>
                  </OrganizationProvider>
                </ProtectedRoute>
              }
            >
              <Route index element={<OrganizerOverviewPage />} />
              <Route
                path="events"
                element={
                  <PerformanceEventAccess>
                    <ConcertDirectoryPage />
                  </PerformanceEventAccess>
                }
              />
              <Route
                path="events/new"
                element={
                  <PerformanceEventAccess>
                    <NewPerformanceEventPage />
                  </PerformanceEventAccess>
                }
              />
              <Route
                path="events/:eventId"
                element={
                  <PerformanceEventAccess>
                    <PerformanceEventPage />
                  </PerformanceEventAccess>
                }
              />
              <Route
                path="events/:eventId/preview"
                element={
                  <RequireOrganizationGrant grant="EVENTS">
                    <EventDetailPage preview />
                  </RequireOrganizationGrant>
                }
              />
              {/* The one-date concert screens are retired for organizers; saved links land in the event workspace. */}
              <Route path="concerts" element={<Navigate to="/organizer/events" replace />} />
              <Route
                path="concerts/:id/preview"
                element={<OrganizerEventRedirect suffix="/preview" />}
              />
              <Route path="concerts/:id" element={<OrganizerEventRedirect />} />
              <Route path="ticket-types" element={<Navigate to="/organizer/events" replace />} />
              <Route path="guests" element={<Navigate to="/organizer/events" replace />} />
              <Route path="artist-bio" element={<Navigate to="/organizer/events" replace />} />
              <Route path="reports" element={<OperationsReportsPage scope="organizer" />} />
              <Route
                path="reconciliation"
                element={
                  <RequireOrganizationGrant grant="FINANCE">
                    <ReconciliationPage />
                  </RequireOrganizationGrant>
                }
              />
              <Route
                path="refund-requests"
                element={
                  <RequireOrganizationGrant grant="FINANCE">
                    <RefundRequestsPage />
                  </RequireOrganizationGrant>
                }
              />
              <Route
                path="revenue"
                element={<Navigate to="/organizer/reports?view=sales" replace />}
              />
              <Route
                path="orders"
                element={
                  <RequireOrganizationGrant grant="FINANCE">
                    <OrganizerOrderList />
                  </RequireOrganizationGrant>
                }
              />
              <Route
                path="orders/:id"
                element={
                  <RequireOrganizationGrant grant="FINANCE">
                    <OrganizerOrderPage />
                  </RequireOrganizationGrant>
                }
              />
              <Route
                path="members"
                element={
                  <RequireOrganizationGrant grant="MEMBERS">
                    <OrganizationMembersPage />
                  </RequireOrganizationGrant>
                }
              />
              <Route path="settings" element={<OrganizationSettingsPage />} />
            </Route>
            <Route
              path="/staff"
              element={
                <ProtectedRoute allowedRoles={['STAFF']}>
                  <OrganizationProvider>
                    <OperationsLayout mode="staff" />
                  </OrganizationProvider>
                </ProtectedRoute>
              }
            >
              <Route index element={<StaffOverviewPage />} />
              <Route path="check-in" element={<StaffCheckInPage />} />
              <Route path="guests" element={<StaffGuestsPage />} />
              <Route path="history" element={<StaffHistoryPage />} />
              <Route path="*" element={<Navigate to="/staff" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}
