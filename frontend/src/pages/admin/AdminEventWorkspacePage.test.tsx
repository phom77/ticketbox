import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as orders from '../../api/management/orders';
import * as operations from '../../api/operations';
import * as organizations from '../../api/organizations';
import { AdminEventWorkspacePage } from './AdminEventWorkspacePage';

vi.mock('../../api/operations');
vi.mock('../../api/management/insights');
vi.mock('../../api/organizations');
vi.mock('../../api/sales');
vi.mock('../../api/management/orders');

const performance = {
  id: 'p1',
  eventId: 'e1',
  title: 'Show',
  organizationId: 'o1',
  legacyConcertId: null,
  venueName: 'Opera House',
  spaceName: 'Main hall',
  startsAt: '2030-05-10T12:00:00Z',
  endsAt: null,
  timezone: 'Asia/Ho_Chi_Minh',
  status: 'ON_SALE',
  salesSuspended: false,
  publicVisible: true,
  saleStartAt: '2030-04-01T12:00:00Z',
  saleEndAt: null,
  publicationStatus: 'APPROVED',
  ticketingAcknowledged: true,
  checkinAcknowledged: false,
  lifecycle: 'SCHEDULED',
  sales: 'ON_SALE',
};

function renderWorkspace(event: Record<string, unknown>) {
  vi.mocked(operations.getOperationsEvent).mockResolvedValue({
    id: 'e1',
    title: 'Night of jazz',
    description: 'A warm evening',
    organizationId: 'o1',
    legacyConcertId: null,
    nextStartsAt: '2030-05-10T12:00:00Z',
    lifecycle: 'SCHEDULED',
    sales: 'ON_SALE',
    performances: [performance],
    ...event,
  } as Awaited<ReturnType<typeof operations.getOperationsEvent>>);
  vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([
    { id: 'o1', name: 'Saigon Live', initialManagerId: 'm' },
  ]);
  return render(
    <MemoryRouter initialEntries={['/admin/events/e1']}>
      <Routes>
        <Route path="/admin/events/:eventId" element={<AdminEventWorkspacePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => vi.resetAllMocks());

describe('admin event workspace', () => {
  it('shows the owner, badges and actions, with the performances in the overview', async () => {
    renderWorkspace({});
    expect(await screen.findByRole('heading', { name: 'Night of jazz' })).toBeVisible();
    expect(await screen.findByText('Owner: Saigon Live')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Edit in organizer workspace' })).toHaveAttribute(
      'href',
      '/organizer/events/e1?organization=o1&show=p1',
    );
    expect(screen.getByRole('link', { name: 'View report' })).toBeVisible();
    expect(screen.getAllByText('Scheduled').length).toBeGreaterThan(0);
    expect(screen.getByRole('table', { name: 'Performances' })).toBeVisible();
    expect(screen.getByText('Opera House · Main hall')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute(
      'href',
      '/admin/events',
    );
  });

  it('wires tabs to real tabpanels and keeps the selection in the URL', async () => {
    renderWorkspace({});
    const overview = await screen.findByRole('tab', { name: 'Overview' });
    expect(overview).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('id', overview.getAttribute('aria-controls'));
    expect(panel).toHaveAttribute('aria-labelledby', overview.id);
    fireEvent.click(screen.getByRole('tab', { name: 'Performances' }));
    expect(screen.getByRole('tab', { name: 'Performances' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      screen.getByRole('tab', { name: 'Performances' }).id,
    );
  });

  it('links orders to their page and formats totals in the order currency', async () => {
    vi.mocked(orders.getAdminOrders).mockResolvedValue([
      {
        id: 'o-1',
        referenceCode: 'TB-100',
        status: 'PAID',
        totalAmount: 25,
        currency: 'USD',
        createdAt: '2030-05-01T10:00:00Z',
      },
    ] as Awaited<ReturnType<typeof orders.getAdminOrders>>);
    renderWorkspace({});
    fireEvent.click(await screen.findByRole('tab', { name: 'Orders' }));
    const link = await screen.findByRole('link', { name: 'TB-100' });
    expect(link).toHaveAttribute('href', '/admin/orders/o-1');
    expect(screen.getByText('$25.00')).toBeVisible();
  });

  it('lists the release history on the Reviews tab', async () => {
    vi.mocked(operations.getOperationsReviews).mockResolvedValue({
      content: [
        {
          id: 'r1',
          revision: 'v1',
          model: 'PERFORMANCE',
          eventId: 'e1',
          performanceId: 'p1',
          legacyConcertId: null,
          organizationId: 'o1',
          title: 'Show',
          status: 'RELEASED',
          submittedAt: '2030-03-01T00:00:00Z',
          publishAt: null,
          reason: null,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    renderWorkspace({});
    fireEvent.click(await screen.findByRole('tab', { name: 'Reviews' }));
    expect(await screen.findByText('Released')).toBeVisible();
    expect(operations.getOperationsReviews).toHaveBeenCalledWith(
      { eventId: 'e1', status: 'ALL', size: 100 },
      expect.anything(),
    );
  });

  it('explains events without an organization and offers no edit action', async () => {
    renderWorkspace({ organizationId: null });
    expect(await screen.findByText(/has no organization/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Edit in organizer workspace' })).toBeNull();
  });
});
