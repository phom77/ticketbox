import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as insights from '../../api/management/insights';
import * as operations from '../../api/operations';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import * as scheduling from '../../api/performanceScheduling';
import { PerformanceDirectory } from './PerformanceDirectory';

vi.mock('../../api/operations');
vi.mock('../../api/management/insights');
vi.mock('../../api/performanceScheduling');

const show = (over: Record<string, unknown>) => ({
  id: 'p1',
  eventId: 'e1',
  title: 'Night of jazz',
  organizationId: 'o1',
  venueName: 'Opera House',
  spaceName: 'Main hall',
  startsAt: '2030-05-10T12:00:00Z',
  endsAt: null,
  timezone: 'Asia/Ho_Chi_Minh',
  status: 'ON_SALE',
  salesSuspended: false,
  lifecycle: 'SCHEDULED',
  sales: 'ON_SALE',
  ...over,
});

function Where() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}

function renderDirectory() {
  return render(
    <MemoryRouter initialEntries={['/admin/performance-operations']}>
      <ToastProvider>
        <Routes>
          <Route path="/admin/performance-operations" element={<PerformanceDirectory />} />
        </Routes>
      </ToastProvider>
      <Where />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(operations.getOperationsReport).mockResolvedValue({
    content: [show({}), show({ id: 'p2', title: 'Paused show', salesSuspended: true })],
    totalElements: 2,
    totalPages: 1,
    number: 0,
    size: 100,
  } as unknown as Awaited<ReturnType<typeof operations.getOperationsReport>>);
  vi.mocked(insights.getSellThrough).mockResolvedValue([
    { performanceId: 'p1', capacity: 200, sold: 50, held: 0, sellThrough: 25, soldLast7Days: 7 },
  ]);
});

describe('PerformanceDirectory', () => {
  it('lists the next seven days by default with badges and sold of capacity', async () => {
    renderDirectory();
    const table = await screen.findByRole('table', { name: 'Live operations' });
    expect(within(table).getByText('Night of jazz')).toBeVisible();
    expect(within(table).getAllByText('Scheduled').length).toBeGreaterThan(0);
    expect(await within(table).findByText('50 of 200')).toBeVisible();
    const call = vi.mocked(operations.getOperationsReport).mock.calls[0][1];
    expect(call.from).toBeTruthy();
    expect(call.to).toBeTruthy();
  });

  it('offers resume only for paused sales and opens the chosen action', async () => {
    renderDirectory();
    await screen.findByRole('table', { name: 'Live operations' });
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Night of jazz' }));
    expect(screen.queryByRole('menuitem', { name: 'Resume sales' })).toBeNull();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Postpone' }));
    expect(
      await screen.findByText('/admin/performance-operations?performance=p1&action=postpone'),
    ).toBeVisible();
  });

  it('leaves ended performances out of the default window', async () => {
    vi.mocked(operations.getOperationsReport).mockResolvedValue({
      content: [show({}), show({ id: 'p3', title: 'Finished show', lifecycle: 'ENDED' })],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 100,
    } as unknown as Awaited<ReturnType<typeof operations.getOperationsReport>>);
    renderDirectory();
    const table = await screen.findByRole('table', { name: 'Live operations' });
    expect(within(table).getByText('Night of jazz')).toBeVisible();
    expect(within(table).queryByText('Finished show')).toBeNull();
  });

  it('pauses sales in the performance organization after a confirmation with a reason', async () => {
    vi.mocked(scheduling.pauseSalesAsSupport).mockResolvedValue({} as never);
    renderDirectory();
    await screen.findByRole('table', { name: 'Live operations' });
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Night of jazz' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Pause sales' }));
    const confirm = screen.getByRole('button', { name: 'Pause sales' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Reason/), 'Venue safety check');
    await userEvent.click(confirm);
    expect(scheduling.pauseSalesAsSupport).toHaveBeenCalledWith(
      'p1',
      'o1',
      expect.any(String),
      'Venue safety check',
    );
  });

  it('offers a distinct message when the window has no performances', async () => {
    vi.mocked(operations.getOperationsReport).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    } as unknown as Awaited<ReturnType<typeof operations.getOperationsReport>>);
    renderDirectory();
    expect(await screen.findByText(/No performances are running or starting/)).toBeVisible();
  });
});
