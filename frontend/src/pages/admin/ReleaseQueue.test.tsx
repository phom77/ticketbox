import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as operations from '../../api/operations';
import * as management from '../../api/performanceManagement';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { ReleaseQueue } from './ReleaseQueue';

vi.mock('../../api/operations');
vi.mock('../../api/performanceManagement');

const row = (id: string, title: string, submittedAt: string, status = 'SUBMITTED') => ({
  id,
  revision: 'r' + id,
  model: 'PERFORMANCE',
  eventId: 'e' + id,
  performanceId: 'p' + id,
  legacyConcertId: null,
  organizationId: 'o1',
  title,
  status,
  submittedAt,
  publishAt: null,
  reason: null,
});
const review = {
  id: 'rev1',
  performanceId: 'p1',
  publishAt: null,
  state: 'SUBMITTED',
  reason: null,
  summary: {
    title: 'Newer',
    description: null,
    venueName: 'Opera House',
    spaceName: 'Main hall',
    startsAt: '2030-05-10T12:00:00Z',
    saleStartAt: '2030-04-01T12:00:00Z',
    saleEndAt: '2030-05-10T10:00:00Z',
    publicVisible: true,
    offers: [
      {
        name: 'Standard',
        price: 500000,
        active: true,
        saleStartAt: '2030-04-01T12:00:00Z',
        saleEndAt: '2030-05-10T10:00:00Z',
      },
    ],
  },
};

function renderQueue(
  view: 'waiting' | 'history' = 'waiting',
  onChange = vi.fn(),
  path = '/admin/event-review',
) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <ReleaseQueue
          organizations={new Map([['o1', 'Saigon Live']])}
          view={view}
          onChange={onChange}
        />
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(operations.getOperationsReviews).mockResolvedValue({
    content: [row('1', 'Newer', '2026-11-20T00:00:00Z'), row('2', 'Older', '2026-11-10T00:00:00Z')],
    totalElements: 2,
    totalPages: 1,
    number: 0,
    size: 100,
  } as Awaited<ReturnType<typeof operations.getOperationsReviews>>);
  vi.mocked(operations.getOperationsPerformanceReview).mockResolvedValue(
    review as unknown as Awaited<ReturnType<typeof operations.getOperationsPerformanceReview>>,
  );
});

describe('ReleaseQueue', () => {
  it('lists submitted releases oldest first and opens the oldest one', async () => {
    renderQueue();
    const list = await screen.findByRole('list');
    const rows = await within(list).findAllByRole('button');
    expect(rows.map((item) => item.querySelector('.rv-row-title')?.textContent)).toEqual([
      'Older',
      'Newer',
    ]);
    expect(rows[0]).toHaveAttribute('aria-current', 'true');
    expect(operations.getOperationsReviews).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'SUBMITTED' }),
      expect.anything(),
    );
    expect(await screen.findByRole('heading', { level: 2, name: 'Older' })).toBeVisible();
    expect(await screen.findByText('Venue and visibility')).toBeVisible();
    expect(await screen.findByRole('table', { name: 'Ticket types' })).toBeVisible();
    // The list carries the key facts without opening the item.
    expect(await within(rows[1]).findByText('Opera House')).toBeVisible();
    expect(within(rows[1]).getByText('1 ticket type')).toBeVisible();
  });

  it('opens the item named in the address and moves between rows with the arrow keys', async () => {
    renderQueue('waiting', vi.fn(), '/admin/event-review?item=1');
    expect(await screen.findByRole('heading', { level: 2, name: 'Newer' })).toBeVisible();
    const rows = within(screen.getByRole('list')).getAllByRole('button');
    expect(rows[1]).toHaveAttribute('aria-current', 'true');
    rows[1].focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(rows[0]).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 2, name: 'Older' })).toBeVisible();
    expect(rows[0]).toHaveAttribute('aria-current', 'true');
  });

  it('selects the next waiting item after a decision', async () => {
    vi.mocked(management.decidePerformanceReview).mockResolvedValue({
      ...review,
      state: 'SCHEDULED',
    } as unknown as Awaited<ReturnType<typeof management.decidePerformanceReview>>);
    renderQueue();
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Newer' })).toBeVisible();
  });

  it('on a narrow screen shows the list first, then the detail with a way back', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    try {
      renderQueue();
      const rows = await within(await screen.findByRole('list')).findAllByRole('button');
      expect(screen.queryByRole('heading', { level: 2, name: 'Older' })).not.toBeInTheDocument();
      await userEvent.click(rows[1]);
      expect(await screen.findByRole('heading', { level: 2, name: 'Newer' })).toBeVisible();
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
      expect(await screen.findByRole('list')).toBeVisible();
    } finally {
      width.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('requires a reason to request changes and records an approval', async () => {
    vi.mocked(management.decidePerformanceReview).mockResolvedValue({
      ...review,
      state: 'SCHEDULED',
    } as unknown as Awaited<ReturnType<typeof management.decidePerformanceReview>>);
    const onChange = vi.fn();
    renderQueue('waiting', onChange);
    const request = await screen.findByRole('button', { name: 'Request changes' });
    expect(request).toBeDisabled();
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(management.decidePerformanceReview).toHaveBeenCalled());
    expect(management.decidePerformanceReview).toHaveBeenCalledWith('p2', 'rev1', 'APPROVE', '');
    await waitFor(() => expect(onChange).toHaveBeenCalled());
  });

  it('shows an empty state for the history view when nothing was decided', async () => {
    vi.mocked(operations.getOperationsReviews).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    } as Awaited<ReturnType<typeof operations.getOperationsReviews>>);
    renderQueue('history');
    expect(await screen.findByText('Nothing has been decided yet.')).toBeVisible();
  });
});
