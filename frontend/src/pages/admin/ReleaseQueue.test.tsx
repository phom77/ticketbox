import { render, screen, waitFor } from '@testing-library/react';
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

function renderQueue(view: 'waiting' | 'history' = 'waiting', onChange = vi.fn()) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/event-review']}>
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
  it('asks for submitted releases and shows the oldest first as cards', async () => {
    renderQueue();
    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual(['Older', 'Newer']);
    expect(operations.getOperationsReviews).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'SUBMITTED' }),
      expect.anything(),
    );
    expect((await screen.findAllByText('Venue and visibility')).length).toBeGreaterThan(0);
    expect((await screen.findAllByRole('table', { name: 'Ticket types' })).length).toBeGreaterThan(
      0,
    );
  });

  it('requires a reason to request changes and records an approval', async () => {
    vi.mocked(management.decidePerformanceReview).mockResolvedValue({
      ...review,
      state: 'SCHEDULED',
    } as unknown as Awaited<ReturnType<typeof management.decidePerformanceReview>>);
    const onChange = vi.fn();
    renderQueue('waiting', onChange);
    const [request] = await screen.findAllByRole('button', { name: 'Request changes' });
    expect(request).toBeDisabled();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Approve' }))[0]);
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
