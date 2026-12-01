import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as insights from '../../api/management/insights';
import * as organizations from '../../api/organizations';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { AdminOrganizationsPage } from './AdminOrganizationsPage';

vi.mock('../../api/organizations');
vi.mock('../../api/management/insights');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([
    {
      id: 'o1',
      name: 'Saigon Live',
      initialManagerId: 'm',
      memberCount: 3,
      status: 'ACTIVE',
      createdAt: '2030-01-05T00:00:00Z',
    },
  ]);
  vi.mocked(organizations.getOrganizerApplications).mockResolvedValue([
    {
      id: 'a1',
      organizationName: 'New Stage',
      managerName: 'Hoa',
      email: 'hoa@example.test',
      firstEvent: 'Opening',
      organizationId: null,
      activationPending: false,
    },
  ]);
  vi.mocked(insights.getOrganizationStats).mockResolvedValue([
    { organizationId: 'o1', liveEvents: 2, orders: 9, netSales: 1500000 },
  ]);
});

const renderPage = (search = '') =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/organizations' + search]}>
        <AdminOrganizationsPage />
      </MemoryRouter>
    </ToastProvider>,
  );

describe('admin organizations', () => {
  it('lists organizations with status, members, live events and 30-day sales', async () => {
    renderPage();
    const row = (await screen.findByText('Saigon Live')).closest('tr')!;
    expect(within(row).getByText('Active')).toBeVisible();
    expect(within(row).getByText('3')).toBeVisible();
    expect(within(row).getByText('2')).toBeVisible();
    expect(within(row).getByText(/1,500,000/)).toBeVisible();
    expect(within(row).getByRole('link', { name: /Saigon Live/ })).toHaveAttribute(
      'href',
      '/admin/organizations/o1',
    );
  });

  it('shows applications as a tab with the waiting count', async () => {
    renderPage();
    const tab = await screen.findByRole('tab', { name: /Applications/ });
    expect(tab).toHaveTextContent('1');
    fireEvent.click(tab);
    expect(await screen.findByText('New Stage')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeVisible();
  });

  it('tells a search with no result apart from an empty directory', async () => {
    renderPage();
    await screen.findByText('Saigon Live');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No organizations match your search.')).toBeVisible();
  });
});
