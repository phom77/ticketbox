import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogInsights } from '../../../api/management/insights';
import { AdminEventsReport } from './AdminEventsReport';

const api = vi.hoisted(() => ({ getCatalogInsights: vi.fn() }));
vi.mock('../../../api/management/insights', () => api);

const insights: CatalogInsights = {
  timezone: 'Asia/Ho_Chi_Minh',
  from: '2026-12-01',
  to: '2026-12-02',
  groupBy: 'DAY',
  generatedAt: '2026-12-05T00:00:00Z',
  eventsByLifecycle: {
    DRAFT: 3,
    IN_REVIEW: 2,
    CHANGES_REQUESTED: 1,
    SCHEDULED: 4,
    ON_SALE: 6,
    SOLD_OUT: 1,
    PAST: 9,
    CANCELLED: 0,
  },
  performancesByStatus: {
    DRAFT: 4,
    IN_REVIEW: 2,
    CHANGES_REQUESTED: 1,
    SCHEDULED: 5,
    ON_SALE: 12,
    SOLD_OUT: 2,
    PAST: 20,
    CANCELLED: 1,
  },
  totals: {
    events: 26,
    performances: 47,
    organizationsWithPublishedEvent: 5,
    upcomingPerformances: { next7Days: 3, next30Days: 11 },
  },
  series: [
    { bucketStart: '2026-12-01', eventsCreated: 2, eventsPublished: 1, performancesStarting: 3 },
    { bucketStart: '2026-12-02', eventsCreated: 0, eventsPublished: 2, performancesStarting: 1 },
  ],
};
const filters = { from: '2026-12-01', to: '2026-12-02', error: undefined };

function renderReport(period = filters) {
  return render(
    <MemoryRouter initialEntries={['/admin/reports?view=events']}>
      <AdminEventsReport filters={period} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getCatalogInsights.mockResolvedValue(insights);
});

describe('AdminEventsReport', () => {
  it('shows totals, status counts and activity for the period', async () => {
    renderReport();
    expect(await screen.findByText('Starting in 7 days')).toBeInTheDocument();
    expect(screen.getByText('26')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Event activity' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Events by status' })).toHaveTextContent('On sale');
    expect(screen.getByRole('list', { name: 'Performances by status' })).toHaveTextContent('Past');
    expect(api.getCatalogInsights).toHaveBeenCalledWith(
      { from: '2026-12-01', to: '2026-12-02', groupBy: 'day' },
      expect.anything(),
    );
  });

  it('retries after a failure', async () => {
    api.getCatalogInsights.mockRejectedValueOnce(new Error('boom'));
    renderReport();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load event figures.');
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(screen.getByText('Starting in 30 days')).toBeInTheDocument());
  });

  it('explains periods longer than 366 days without calling the API', async () => {
    renderReport({ from: '2025-01-01', to: '2026-12-02', error: undefined });
    expect(await screen.findByRole('alert')).toHaveTextContent('at most 366 days');
    expect(api.getCatalogInsights).not.toHaveBeenCalled();
  });
});
