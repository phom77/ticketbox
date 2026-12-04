import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as insights from '../../api/management/insights';
import * as operations from '../../api/operations';
import * as organizations from '../../api/organizations';
import { AdminEventsPage } from './AdminEventsPage';

vi.mock('../../api/operations');
vi.mock('../../api/organizations');
vi.mock('../../api/management/insights');

const base = {
  description: null,
  category: null,
  legacyConcertId: null,
  performanceCount: 1,
  preparing: false,
  changesRequested: false,
  actionPerformanceId: null,
  changeReason: null,
  posterUrl: null,
  status: 'ON_SALE',
  contentChangeInReview: false,
};
const live = {
  ...base,
  id: 'e1',
  title: 'Night of jazz',
  organizationId: 'o1',
  nextStartsAt: '2030-05-10T12:00:00Z',
  lifecycle: 'SCHEDULED',
  sales: 'ON_SALE',
};
const draft = {
  ...base,
  id: 'e2',
  title: 'Winter draft',
  organizationId: 'o1',
  nextStartsAt: null,
  lifecycle: 'DRAFT',
  sales: 'NOT_ON_SALE',
};
const paged = (content: unknown[]) => ({
  content,
  totalElements: content.length,
  totalPages: 1,
  number: 0,
  size: 100,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([
    { id: 'o1', name: 'Saigon Live', initialManagerId: 'm' },
  ]);
  vi.mocked(operations.getOperationsEvents).mockResolvedValue(
    paged([live, draft]) as Awaited<ReturnType<typeof operations.getOperationsEvents>>,
  );
  vi.mocked(operations.getOperationsReport).mockResolvedValue(
    paged([
      { id: 'p1', eventId: 'e1', startsAt: '2030-05-10T12:00:00Z', lifecycle: 'SCHEDULED' },
    ]) as Awaited<ReturnType<typeof operations.getOperationsReport>>,
  );
  vi.mocked(insights.getSellThrough).mockResolvedValue([
    { performanceId: 'p1', capacity: 100, sold: 40, held: 0, sellThrough: 40, soldLast7Days: 5 },
  ]);
});

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={['/admin/events' + search]}>
      <AdminEventsPage />
    </MemoryRouter>,
  );
}

describe('AdminEventsPage', () => {
  it('lists events with owner, badges, sold and capacity, and links each row', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: 'Events' });
    const row = within(table).getByRole('link', { name: /Night of jazz/ });
    expect(row).toHaveAttribute('href', '/admin/events/e1');
    expect(within(table).getAllByText('Saigon Live')).toHaveLength(2);
    expect(await within(table).findByText('40 of 100')).toBeVisible();
    expect(within(table).getByRole('meter')).toHaveAttribute('aria-valuenow', '40');
    expect(within(table).getByText('Draft')).toBeVisible();
    expect(screen.getByRole('link', { name: /Create event/ })).toHaveAttribute(
      'href',
      '/admin/events/new',
    );
  });

  it('filters by lifecycle and says so when nothing matches', async () => {
    renderPage('?lifecycle=ENDED');
    expect(await screen.findByText('No events match these filters.')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(screen.getByRole('table', { name: 'Events' })).toBeVisible());
  });

  it('shows a distinct empty state when there are no events at all', async () => {
    vi.mocked(operations.getOperationsEvents).mockResolvedValue(
      paged([]) as Awaited<ReturnType<typeof operations.getOperationsEvents>>,
    );
    renderPage();
    expect(await screen.findByText(/No events yet/)).toBeVisible();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    vi.mocked(operations.getOperationsEvents).mockRejectedValueOnce(new Error('down'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Events' })).toBeVisible();
  });
});
