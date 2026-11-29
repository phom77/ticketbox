import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as operations from '../../api/operations';
import * as organizations from '../../api/organizations';
import { AdminEventWorkspacePage } from './AdminEventWorkspacePage';

vi.mock('../../api/operations');
vi.mock('../../api/organizations');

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
};

function renderWorkspace(event: Record<string, unknown>) {
  vi.mocked(operations.getOperationsEvent).mockResolvedValue({
    id: 'e1',
    title: 'Night of jazz',
    description: null,
    organizationId: 'o1',
    legacyConcertId: null,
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
  it('edits in support mode and summarizes the performance', async () => {
    renderWorkspace({});
    expect(await screen.findByRole('heading', { name: 'Night of jazz' })).toBeVisible();
    expect(screen.getByText('Owner: Saigon Live')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Edit in organizer workspace' })).toHaveAttribute(
      'href',
      '/organizer/events/e1?organization=o1&show=p1',
    );
    expect(screen.getByText('On sale')).toBeVisible();
    expect(screen.getByText('Opera House · Main hall')).toBeVisible();
    expect(screen.getByText('Synchronized')).toBeVisible();
    expect(screen.getByText('Waiting for confirmation')).toBeVisible();
    expect(screen.getByText(/goes through release review/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Open review',
      'Open operations',
      'View report',
    ]);
  });

  it('opens legacy-linked events like native ones', async () => {
    renderWorkspace({ legacyConcertId: 'e1' });
    expect(await screen.findByRole('link', { name: 'Edit in organizer workspace' })).toBeVisible();
  });

  it('explains events without an organization and offers no edit action', async () => {
    renderWorkspace({ organizationId: null });
    expect(await screen.findByText('This event has no organization')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Edit in organizer workspace' })).toBeNull();
  });
});
