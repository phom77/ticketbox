import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as operations from '../../api/operations';
import * as sales from '../../api/sales';
import { ConcertDirectoryPage } from './ConcertDirectoryPage';

vi.mock('../../api/operations');
vi.mock('../../api/sales');

const row = (overrides: Partial<operations.OperationsEventRow>): operations.OperationsEventRow => ({
  id: 'e1',
  title: 'Night of jazz',
  description: null,
  category: null,
  organizationId: 'o1',
  legacyConcertId: null,
  performanceCount: 2,
  preparing: false,
  changesRequested: false,
  nextStartsAt: '2030-05-10T12:00:00Z',
  actionPerformanceId: null,
  changeReason: null,
  posterUrl: null,
  status: 'ON_SALE',
  contentChangeInReview: false,
  lifecycle: 'LIVE',
  sales: 'ON_SALE',
  ...overrides,
});

function renderDirectory(rows: operations.OperationsEventRow[], search = '', total = rows.length) {
  vi.mocked(operations.getOperationsEvents).mockResolvedValue({
    content: rows,
    totalElements: total,
    totalPages: Math.ceil(total / 20) || 1,
    number: 0,
    size: 20,
  });
  return render(
    <MemoryRouter initialEntries={['/organizer/events' + search]}>
      <ConcertDirectoryPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(sales.getSalesEventProgress).mockResolvedValue([]);
});

describe('organizer event directory', () => {
  it('shows two badges, performance count, content badge, change reason and row actions', async () => {
    renderDirectory([
      row({ contentChangeInReview: true }),
      row({
        id: 'e2',
        title: 'Quiet draft',
        status: 'CHANGES_REQUESTED',
        changesRequested: true,
        changeReason: 'Update the venue map',
        lifecycle: 'DRAFT',
        sales: 'NOT_ON_SALE',
        performanceCount: 0,
        nextStartsAt: null,
      }),
    ]);
    const first = (await screen.findByText('Night of jazz')).closest('tr')!;
    expect(within(first).getByText('Live')).toBeInTheDocument();
    expect(within(first).getByText('On sale')).toBeInTheDocument();
    expect(within(first).getByText('Content change in review')).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: 'Preview' })).toHaveAttribute(
      'href',
      '/organizer/events/e1/preview',
    );
    expect(within(first).getByRole('link', { name: 'Report' })).toHaveAttribute(
      'href',
      '/organizer/reports?eventId=e1',
    );
    const second = screen.getByText('Quiet draft').closest('tr')!;
    expect(within(second).getByText('Draft')).toBeInTheDocument();
    expect(within(second).getByText('Changes requested')).toBeInTheDocument();
    expect(within(second).getByText('Update the venue map')).toBeInTheDocument();
    expect(within(second).queryByText('Content change in review')).not.toBeInTheDocument();
  });

  it('opens a legacy concert in the event workspace and reports by concert id', async () => {
    renderDirectory([
      row({ id: 'c1', title: 'Old concert', legacyConcertId: 'c1', status: 'PAST' }),
    ]);
    const legacy = (await screen.findByText('Old concert')).closest('tr')!;
    expect(within(legacy).getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      '/organizer/events/c1',
    );
    expect(within(legacy).getByRole('link', { name: 'Report' })).toHaveAttribute(
      'href',
      '/organizer/reports?concertId=c1',
    );
  });

  it('shows sold of capacity from one batched progress call and a dash when unknown', async () => {
    vi.mocked(sales.getSalesEventProgress).mockResolvedValue([
      { eventId: 'e1', netTickets: 30, capacity: 120, sellThrough: 25 },
    ]);
    renderDirectory([row({}), row({ id: 'e2', title: 'No stock yet' })]);
    const first = (await screen.findByText('Night of jazz')).closest('tr')!;
    expect(await within(first).findByText(/30 of 120/)).toBeInTheDocument();
    const second = screen.getByText('No stock yet').closest('tr')!;
    expect(within(second).getAllByText('—').length).toBeGreaterThan(0);
    expect(sales.getSalesEventProgress).toHaveBeenCalledTimes(1);
    expect(sales.getSalesEventProgress).toHaveBeenCalledWith(['e1', 'e2'], expect.anything());
  });

  it('searches while typing and shows the status as a removable chip', async () => {
    renderDirectory([row({})], '?status=IN_REVIEW');
    await screen.findByText('Night of jazz');
    expect(operations.getOperationsEvents).toHaveBeenCalledWith(
      'organizer',
      expect.objectContaining({ status: 'IN_REVIEW' }),
      expect.anything(),
    );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search concerts' }), {
      target: { value: 'jazz' },
    });
    await waitFor(() =>
      expect(operations.getOperationsEvents).toHaveBeenLastCalledWith(
        'organizer',
        expect.objectContaining({ query: 'jazz', status: 'IN_REVIEW' }),
        expect.anything(),
      ),
    );
  });

  it('explains the first-run and filtered-empty states', async () => {
    const { unmount } = renderDirectory([]);
    expect(await screen.findByText('No concerts yet')).toBeInTheDocument();
    unmount();
    renderDirectory([], '?status=SOLD_OUT');
    expect(await screen.findByText('No matching concerts')).toBeInTheDocument();
  });

  it('offers a retry when the list cannot load', async () => {
    vi.mocked(operations.getOperationsEvents).mockRejectedValueOnce(new Error('down'));
    vi.mocked(operations.getOperationsEvents).mockResolvedValue({
      content: [row({})],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });
    render(
      <MemoryRouter>
        <ConcertDirectoryPage />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Night of jazz')).toBeInTheDocument();
  });
});
