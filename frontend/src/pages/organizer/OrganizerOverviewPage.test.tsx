import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrganizerOverviewPage } from './OrganizerOverviewPage';

const grants = vi.hoisted(() => ({ current: ['EVENTS', 'FINANCE', 'MEMBERS'] as string[] }));
const api = vi.hoisted(() => ({
  getSalesSummary: vi.fn(),
  getSalesTrend: vi.fn(),
  getSalesOnSale: vi.fn(),
  getSalesUpcoming: vi.fn(),
  getOperationsEvents: vi.fn(),
  getOperationsReport: vi.fn(),
  getOrganizerRefundRequests: vi.fn(),
  getOrganizationProfile: vi.fn(),
  getOrganizationMembers: vi.fn(),
}));

vi.mock('../../api/sales', () => ({
  getSalesSummary: api.getSalesSummary,
  getSalesTrend: api.getSalesTrend,
  getSalesOnSale: api.getSalesOnSale,
  getSalesUpcoming: api.getSalesUpcoming,
  getUsdRate: vi.fn(),
}));
vi.mock('../../api/operations', () => ({
  getOperationsEvents: api.getOperationsEvents,
  getOperationsReport: api.getOperationsReport,
}));
vi.mock('../../api/refundRequests', () => ({
  getOrganizerRefundRequests: api.getOrganizerRefundRequests,
}));
vi.mock('../../api/organizationProfile', () => ({
  getOrganizationProfile: api.getOrganizationProfile,
}));
vi.mock('../../api/organizations', () => ({ getOrganizationMembers: api.getOrganizationMembers }));
vi.mock('../../api/management/checkin', () => ({
  getManagedCheckinSummary: vi.fn().mockResolvedValue({
    checkedIn: 3,
    validTickets: 7,
    usedTickets: 3,
  }),
}));
vi.mock('../../features/organizations/OrganizationProvider', () => ({
  useOrganization: () => ({
    selected: { id: 'org-1', name: 'Saigon Sound', grants: grants.current },
  }),
  GrantAccessState: ({ title }: { title: string }) => <p>{title}</p>,
}));

const figures = (tickets: number, finance: boolean) => ({
  ticketsSold: tickets,
  ticketsRefunded: 0,
  netTickets: tickets,
  orders: 5,
  ...(finance ? { grossSales: tickets * 1000, refunds: 0, netSales: tickets * 1000 } : {}),
});
const summary = (finance: boolean, withPrevious = true) => ({
  scope: { type: 'ORGANIZATION' },
  from: '2026-12-01',
  to: '2026-12-07',
  timezone: 'Asia/Ho_Chi_Minh',
  provisional: false,
  ...figures(10, finance),
  ...(withPrevious ? { previous: { ...figures(5, finance) } } : {}),
});
const page = (content: unknown[], totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: 1,
  number: 0,
  size: 20,
});
const eventRow = (id: string, title: string, extra = {}) => ({
  id,
  title,
  actionPerformanceId: id + '-p',
  legacyConcertId: null,
  changeReason: null,
  ...extra,
});

const kpiLabels = () =>
  Array.from(document.querySelectorAll('.tb-kpi-label')).map((node) => node.textContent);

function setup(
  options: { finance?: boolean; previous?: boolean; onSaleFails?: boolean; report?: unknown } = {},
) {
  const finance = options.finance ?? true;
  api.getSalesSummary.mockResolvedValue(summary(finance, options.previous ?? true));
  api.getSalesTrend.mockResolvedValue({
    groupBy: 'day',
    timezone: 'Asia/Ho_Chi_Minh',
    from: '2026-12-01',
    to: '2026-12-02',
    provisional: false,
    buckets: [{ start: '2026-12-01', ...figures(4, finance) }],
  });
  if (options.onSaleFails) api.getSalesOnSale.mockRejectedValue(new Error('down'));
  else
    api.getSalesOnSale.mockResolvedValue([
      {
        performanceId: 'p1',
        eventId: 'e1',
        title: 'Headline show',
        startsAt: '2030-01-01T12:00:00Z',
        netTickets: 30,
        capacity: 120,
      },
    ]);
  api.getSalesUpcoming.mockResolvedValue([]);
  api.getOperationsEvents.mockImplementation(
    async (_scope: string, filters: { status?: string }) => {
      if (filters.status === 'CHANGES_REQUESTED')
        return page([eventRow('e3', 'Winter Jazz', { changeReason: 'Update the venue map' })], 5);
      if (filters.status === 'PREPARING') return page([eventRow('e4', 'Folk Revival')]);
      return page([eventRow('e1', 'Any')]);
    },
  );
  api.getOperationsReport.mockResolvedValue(options.report ?? page([]));
  api.getOrganizerRefundRequests.mockResolvedValue(page([], 4));
  api.getOrganizationProfile.mockResolvedValue({
    organizationId: 'org-1',
    displayName: 'Saigon Sound',
    reportingTimezone: 'Asia/Ho_Chi_Minh',
    version: 1,
    canEditProfile: true,
    canEditStatementDetails: true,
  });
  api.getOrganizationMembers.mockResolvedValue([{ accountId: 'a' }]);
  return render(
    <MemoryRouter>
      <OrganizerOverviewPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  grants.current = ['EVENTS', 'FINANCE', 'MEMBERS'];
});

describe('organizer dashboard', () => {
  it('shows KPIs with the change against the previous period and a trend', async () => {
    setup();
    await waitFor(() =>
      expect(kpiLabels()).toEqual(['Net sales', 'Gross sales', 'Refunds', 'Net tickets', 'Orders']),
    );
    expect((await screen.findAllByText(/100%/)).length).toBeGreaterThan(0);
    expect(api.getSalesSummary).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ compare: 'previous' }),
    );
    expect(await screen.findByRole('heading', { name: 'Sales trend' })).toBeInTheDocument();
    await waitFor(() => expect(api.getSalesTrend).toHaveBeenCalled());
  });

  it('omits the change when the API sends no previous period', async () => {
    setup({ previous: false });
    await waitFor(() => expect(kpiLabels()).toContain('Net tickets'));
    await screen.findByText('Headline show');
    expect(document.querySelector('.tb-kpi-delta')).toBeNull();
  });

  it('hides money cards without FINANCE', async () => {
    grants.current = ['EVENTS'];
    setup({ finance: false });
    await waitFor(() => expect(kpiLabels()).toEqual(['Net tickets', 'Orders']));
    expect(api.getOrganizerRefundRequests).not.toHaveBeenCalled();
  });

  it('lists what needs attention with links to act', async () => {
    setup();
    const card = (await screen.findByRole('heading', { name: 'Needs attention' })).closest(
      'section',
    )!;
    const changes = await within(card).findByRole('link', { name: /Winter Jazz/ });
    expect(changes).toHaveAttribute('href', '/organizer/events/e3?show=e3-p&step=review');
    expect(within(card).getByText('Update the venue map')).toBeInTheDocument();
    expect(
      within(card).getByRole('link', { name: /View all 5 concerts with changes requested/ }),
    ).toHaveAttribute('href', '/organizer/events?status=CHANGES_REQUESTED');
    expect(
      await within(card).findByRole('link', { name: /4 refund requests are waiting/ }),
    ).toHaveAttribute('href', '/organizer/refund-requests');
    expect(within(card).getByRole('link', { name: /Folk Revival/ })).toBeInTheDocument();
  });

  it('asks the report for paused sales and counts every one, not only the rows shown', async () => {
    setup({
      report: page(
        [
          {
            id: 'p-9',
            eventId: 'e-9',
            title: 'Rock Night',
            startsAt: '2026-12-20T12:00:00Z',
            salesSuspended: true,
            lifecycle: 'SCHEDULED',
          },
        ],
        42,
      ),
    });
    const card = (await screen.findByRole('heading', { name: 'Needs attention' })).closest(
      'section',
    )!;
    const paused = await within(card).findByRole('link', { name: /Rock Night/ });
    expect(paused).toHaveAttribute('href', '/organizer/events/e-9?show=p-9&step=tickets');
    expect(within(card).getByRole('heading', { name: /Sales paused/ })).toHaveTextContent('42');
    expect(api.getOperationsReport).toHaveBeenCalledWith(
      'organizer',
      expect.objectContaining({ status: 'SALES_PAUSED' }),
      expect.anything(),
    );
  });

  it('leaves out the setup checklist and the organization tools card', async () => {
    setup();
    expect(await screen.findByText('Needs attention')).toBeInTheDocument();
    expect(screen.queryByText('Set up your organization')).not.toBeInTheDocument();
    expect(screen.queryByText('Organization tools')).not.toBeInTheDocument();
  });

  it('loads sections independently: a failing on-sale list does not hide the rest', async () => {
    setup({ onSaleFails: true });
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0);
    await waitFor(() => expect(kpiLabels()).toContain('Net tickets'));
    expect(await screen.findByText('Winter Jazz')).toBeInTheDocument();
  });
});
