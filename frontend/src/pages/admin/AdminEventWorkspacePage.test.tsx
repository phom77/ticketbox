import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as operations from '../../api/operations';
import * as organizations from '../../api/organizations';
import { AdminEventWorkspacePage } from './AdminEventWorkspacePage';

vi.mock('../../api/operations');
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
