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
  vi.mocked(insights.getCatalogInsights).mockResolvedValue({
    timezone: 'Asia/Ho_Chi_Minh',
    from: '',
    to: '',
    groupBy: 'DAY',
    generatedAt: '',
    eventsByLifecycle: {
      DRAFT: 1,
      IN_REVIEW: 0,
      CHANGES_REQUESTED: 0,
      SCHEDULED: 3,
      ON_SALE: 5,
      SOLD_OUT: 0,
      PAST: 7,
      CANCELLED: 0,
    },
    performancesByStatus: {
      DRAFT: 0,
      IN_REVIEW: 0,
      CHANGES_REQUESTED: 0,
      SCHEDULED: 0,
      ON_SALE: 0,
      SOLD_OUT: 0,
      PAST: 0,
      CANCELLED: 0,
    },
    totals: {
      events: 16,
      performances: 20,
      organizationsWithPublishedEvent: 4,
      upcomingPerformances: { next7Days: 6, next30Days: 11 },
    },
    series: [],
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
  it('shows the headline KPIs with the change against the previous period', async () => {
    renderPage();
    const tickets = (
      await screen.findByText('Tickets sold', { selector: '.tb-kpi-label' })
    ).closest('.tb-kpi') as HTMLElement;
    expect(tickets).toHaveTextContent('10');
    expect(
      await within(tickets).findByText('Up 100% compared with the previous period'),
    ).toBeInTheDocument();
    const sales = screen
      .getByText('Net sales', { selector: '.tb-kpi-label' })
      .closest('.tb-kpi') as HTMLElement;
    expect(sales).toHaveTextContent('2M');
    const events = screen
      .getByText('Events', { selector: '.tb-kpi-label' })
      .closest('.tb-kpi') as HTMLElement;
    expect(events).toHaveTextContent('16');
    expect(events).toHaveTextContent('5 on sale now');
    const upcoming = screen.getByText('Starting in 7 days').closest('.tb-kpi') as HTMLElement;
    expect(upcoming).toHaveTextContent('6');
    expect(upcoming).toHaveTextContent('11 in 30 days');
    const payment = screen.getByText('Payment success').closest('.tb-kpi') as HTMLElement;
    expect(payment).toHaveTextContent('80%');
    expect(payment).toHaveTextContent('8 of 10');
  });

  it('plots tickets and net sales together with exact values', async () => {
    renderPage();
    const chart = await screen.findByRole('group', { name: 'Tickets and net sales' });
    const figure = chart.closest('figure') as HTMLElement;
    expect(within(figure).getByRole('table')).toBeInTheDocument();
    expect(figure.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(figure.querySelector('tbody tr')).toHaveTextContent('5');
  });

  it('counts events by status and shows payment success per provider', async () => {
    renderPage();
    const status = await screen.findByRole('list', { name: 'Events by status' });
    expect(within(status).getByText('On sale').parentElement).toHaveTextContent('5');
    expect(within(status).getByText('Past').parentElement).toHaveTextContent('7');
    const health = await screen.findByRole('list', { name: 'Payment health' });
    expect(within(health).getByText('MoMo')).toBeVisible();
    expect(within(health).getByText('80%')).toBeVisible();
    expect(within(health).getByRole('img', { name: /MoMo: Succeeded 8/ })).toBeVisible();
  });

  it('lists performances starting within 24 hours with how full they are', async () => {
    renderPage();
    const soon = await screen.findByRole('list', { name: 'Starting soon' });
    expect(within(soon).getByRole('link', { name: /Night of jazz/ })).toHaveAttribute(
      'href',
      '/admin/events/e1?show=p1',
    );
    expect(await within(soon).findByText('60%')).toBeVisible();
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

  it('keeps the other cards when one source fails, and offers a retry', async () => {
    vi.mocked(sales.getAdminSalesSummary).mockRejectedValue(new Error('down'));
    renderPage();
    expect(await screen.findByRole('button', { name: 'Try again: Tickets sold' })).toBeVisible();
    expect(await screen.findByRole('list', { name: 'Events by status' })).toBeVisible();
    expect(await screen.findByRole('list', { name: 'Payment health' })).toBeVisible();
  });

  it('says so quietly when nothing is waiting', async () => {
    vi.mocked(queues.loadReleases).mockResolvedValue({ count: 0, oldest: null });
    renderPage();
    expect(await screen.findByText(/Nothing is waiting for a decision/)).toBeVisible();
  });
});
