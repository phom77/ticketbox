import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as insights from '../../api/management/insights';
import * as operations from '../../api/operations';
import * as sales from '../../api/sales';
import { AdminOverviewPage } from './AdminOverviewPage';

vi.mock('../../api/operations');
vi.mock('../../api/sales');
vi.mock('../../api/management/insights');
vi.mock('./queueSummaries', async (importOriginal) => {
  const original = await importOriginal<typeof import('./queueSummaries')>();
  return {
    ...original,
    loadReleases: vi.fn(),
    loadContent: vi.fn(),
    loadSchedule: vi.fn(),
    loadRefunds: vi.fn(),
    supportLoader: () => vi.fn().mockResolvedValue({ count: 0, oldest: null }),
  };
});

import * as queues from './queueSummaries';

const figures = (netSales: number, netTickets: number, orders: number, refunds: number) => ({
  ticketsSold: netTickets,
  ticketsRefunded: 0,
  netTickets,
  orders,
  grossSales: netSales,
  refunds,
  netSales,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(sales.getAdminSalesSummary).mockResolvedValue({
    ...figures(2000000, 10, 4, 0),
    previous: figures(1000000, 5, 4, 0),
  } as Awaited<ReturnType<typeof sales.getAdminSalesSummary>>);
  vi.mocked(sales.getAdminSalesTrend).mockResolvedValue({
    groupBy: 'day',
    timezone: 'Asia/Ho_Chi_Minh',
    from: '',
    to: '',
    provisional: false,
    buckets: [
      { start: '2026-11-28T00:00:00', ...figures(1000000, 5, 2, 0) },
      { start: '2026-11-29T00:00:00', ...figures(1000000, 5, 2, 0) },
    ],
  });
  vi.mocked(sales.getAdminSalesBreakdown).mockResolvedValue({
    by: 'event',
    timezone: 'Asia/Ho_Chi_Minh',
    from: '',
    to: '',
    provisional: false,
    rows: [
      { eventId: 'e1', label: 'Night of jazz', provisional: false, ...figures(2000000, 10, 4, 0) },
    ],
  });
  vi.mocked(operations.getOperationsReport).mockResolvedValue({
    content: [
      {
        id: 'p1',
        eventId: 'e1',
        title: 'Night of jazz',
        startsAt: '2030-05-10T12:00:00Z',
        lifecycle: 'SCHEDULED',
        sales: 'ON_SALE',
      },
    ],
    totalElements: 1,
    totalPages: 1,
    number: 0,
    size: 100,
  } as unknown as Awaited<ReturnType<typeof operations.getOperationsReport>>);
  vi.mocked(insights.getSellThrough).mockResolvedValue([
    { performanceId: 'p1', capacity: 100, sold: 60, held: 0, sellThrough: 60, soldLast7Days: 14 },
  ]);
  vi.mocked(insights.getPaymentHealth).mockResolvedValue({
    from: '',
    to: '',
    timezone: 'Asia/Ho_Chi_Minh',
    providers: [
      {
        provider: 'MOMO',
        initiated: { count: 10, amount: 0 },
        succeeded: { count: 8, amount: 0 },
        failed: { count: 1, amount: 0 },
        unknown: { count: 0, amount: 0 },
        abandoned: { count: 1, amount: 0 },
      },
    ],
  });
  vi.mocked(queues.loadReleases).mockResolvedValue({ count: 2, oldest: '2026-11-20T00:00:00Z' });
  vi.mocked(queues.loadContent).mockResolvedValue({ count: 0, oldest: null });
  vi.mocked(queues.loadSchedule).mockResolvedValue({ count: 0, oldest: null });
  vi.mocked(queues.loadRefunds).mockResolvedValue({ count: 0, oldest: null, days: 5 });
});

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminOverviewPage />
    </MemoryRouter>,
  );
}

describe('AdminOverviewPage', () => {
  it('shows KPIs with the change against the previous period, top events and payment health', async () => {
    renderPage();
    expect((await screen.findAllByText('Net sales')).length).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText('Up 100% compared with the previous period')).length,
    ).toBeGreaterThan(0);
    const top = await screen.findByRole('list', { name: 'Top events' });
    expect(within(top).getByText('Night of jazz')).toBeVisible();
    expect(within(top).getByRole('link', { name: /Night of jazz/ })).toHaveAttribute(
      'href',
      '/admin/events/e1',
    );
    const health = await screen.findByRole('list', { name: 'Payment health' });
    expect(within(health).getByText('MoMo')).toBeVisible();
    expect(within(health).getByText('80%')).toBeVisible();
    expect(within(health).getByRole('img', { name: /MoMo: Succeeded 8/ })).toBeVisible();
    const sell = await screen.findByRole('table', { name: 'Sell-through' });
    expect(await within(sell).findByText('60 of 100')).toBeVisible();
    expect(within(sell).getByRole('meter', { name: 'Share of capacity sold' })).toHaveAttribute(
      'aria-valuenow',
      '60',
    );
    expect(screen.queryByText(/Updated/)).toBeNull();
  });

  it('shows only the queues that wait, and reloads the sales when the period changes', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: /Releases to review/ })).toHaveAttribute(
      'href',
      '/admin/event-review',
    );
    expect(screen.queryByRole('link', { name: /Open Content changes/ })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Today' }));
    await screen.findAllByText('Net sales');
    expect(vi.mocked(sales.getAdminSalesTrend).mock.calls.slice(-1)[0]?.[1]).toBe('hour');
  });

  it('shows the live platform pulse, conversion figures and where sales came from', async () => {
    vi.mocked(insights.getOrganizationStats).mockResolvedValue([
      { organizationId: 'o1', liveEvents: 2, orders: 4, netSales: 2000000 },
      { organizationId: 'o2', liveEvents: 0, orders: 0, netSales: 0 },
    ]);
    vi.mocked(sales.getAdminSalesBreakdown).mockImplementation(async (_range, by) => ({
      by,
      timezone: 'Asia/Ho_Chi_Minh',
      from: '',
      to: '',
      provisional: false,
      rows:
        by === 'provider'
          ? [
              { key: 'MOMO', label: 'MOMO', provisional: false, ...figures(1500000, 6, 3, 0) },
              { key: 'VNPAY', label: 'VNPAY', provisional: false, ...figures(500000, 4, 1, 0) },
            ]
          : [
              {
                eventId: 'e1',
                key: 'o1',
                label: 'Night of jazz',
                provisional: false,
                ...figures(2000000, 10, 4, 0),
              },
            ],
    }));
    renderPage();
    const pulse = await screen.findByRole('heading', { name: 'Right now' });
    const pulseCard = pulse.closest('section, article, div.tb-card') as HTMLElement;
    expect(await within(pulseCard).findByText('On sale now')).toBeVisible();
    expect(within(pulseCard).getByText('Organizers selling').parentElement).toHaveTextContent('1');
    expect(await screen.findByText('Average order')).toBeVisible();
    // 2,000,000 gross over 4 orders; 8 of 10 payments succeeded; one checkout abandoned.
    expect(screen.getByText('Payment success').parentElement).toHaveTextContent('80%');
    expect(screen.getByText('8 of 10 payments')).toBeVisible();
    expect(screen.getByText('Abandoned checkouts').parentElement).toHaveTextContent('1');
    const methods = await screen.findByRole('list', { name: 'Payment methods' });
    expect(within(methods).getByText('75% · 6 tickets')).toBeVisible();
    expect(await screen.findByRole('list', { name: 'Starting soon' })).toBeVisible();
  });

  it('says so quietly when nothing is waiting', async () => {
    vi.mocked(queues.loadReleases).mockResolvedValue({ count: 0, oldest: null });
    renderPage();
    expect(await screen.findByText(/Nothing is waiting for a decision/)).toBeVisible();
  });
});
