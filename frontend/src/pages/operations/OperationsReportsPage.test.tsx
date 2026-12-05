import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OperationsReportsPage } from './OperationsReportsPage';

const grants = vi.hoisted(() => ({ value: ['EVENTS', 'FINANCE'] as string[] }));
vi.mock('../../features/organizations/OrganizationProvider', () => ({
  useOrganization: () => ({ selected: { id: 'org-1', name: 'Dawn', grants: grants.value } }),
  GrantAccessState: ({ title }: { title: string }) => <p role="alert">{title}</p>,
}));
vi.mock('../../features/reporting/SalesReport', () => ({ SalesReport: () => <p>sales view</p> }));
vi.mock('../../features/reporting/StatementsView', () => ({
  StatementsView: () => <p>statements view</p>,
}));
vi.mock('../../features/reporting/ReconciliationPage', () => ({
  ReconciliationPage: () => <p>reconciliation view</p>,
}));
const api = vi.hoisted(() => ({ getOperationsReport: vi.fn(), getOperationsEvents: vi.fn() }));
vi.mock('../../api/operations', () => api);

const row = {
  id: 'p1',
  eventId: 'e1',
  title: 'Opening night',
  startsAt: '2026-12-10T12:00:00Z',
  venueName: 'Capital Studio',
  spaceName: 'Main hall',
  status: 'ON_SALE',
  salesSuspended: true,
  publicationStatus: 'RELEASED',
  ticketingAcknowledged: true,
  checkinAcknowledged: false,
};

function open(path = '/organizer/reports') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <OperationsReportsPage scope="organizer" />
    </MemoryRouter>,
  );
}

describe('Organizer reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grants.value = ['EVENTS', 'FINANCE'];
    api.getOperationsEvents.mockResolvedValue({ content: [], totalElements: 0 });
    api.getOperationsReport.mockResolvedValue({
      content: [row],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
  });

  it('shows the four views to a member with events and finance and switches between them', async () => {
    open();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Sales',
      'Operations',
      'Reconciliation',
      'Statements',
    ]);
    expect(screen.getByText('sales view')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Statements' }));
    expect(await screen.findByText('statements view')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Reconciliation' }));
    expect(await screen.findByText('reconciliation view')).toBeInTheDocument();
  });

  it('hides the finance views without FINANCE', () => {
    grants.value = ['EVENTS'];
    open();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Sales',
      'Operations',
    ]);
    expect(screen.queryByRole('link', { name: 'Organization orders' })).toBeNull();
  });

  it('lists performances with status, publication and sync badges', async () => {
    open('/organizer/reports?view=operations');
    expect(await screen.findByText('Opening night')).toBeInTheDocument();
    expect(screen.getByText('On sale')).toBeInTheDocument();
    expect(screen.getByText('Sales paused')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.getByText('Synced')).toBeInTheDocument();
    expect(screen.getByText('Awaiting sync')).toBeInTheDocument();
    expect(api.getOperationsReport).toHaveBeenCalledWith(
      'organizer',
      expect.objectContaining({ size: 20 }),
      expect.anything(),
    );
  });

  it('applies a status filter at once and sets the as-of time for On sale now', async () => {
    open('/organizer/reports?view=operations');
    await screen.findByText('Opening night');
    fireEvent.click(screen.getByRole('combobox', { name: /performance status/i }));
    fireEvent.click(await screen.findByRole('option', { name: 'On sale now' }));
    await waitFor(() =>
      expect(api.getOperationsReport).toHaveBeenLastCalledWith(
        'organizer',
        expect.objectContaining({ status: 'ON_SALE_NOW', asOf: expect.any(String) }),
        expect.anything(),
      ),
    );
  });

  it('shows the filtered empty state', async () => {
    api.getOperationsReport.mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
    });
    open('/organizer/reports?view=operations&status=DRAFT');
    expect(await screen.findByText(/no performances match these filters/i)).toBeInTheDocument();
  });
});
