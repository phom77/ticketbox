import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as settings from '../../api/businessSettings';
import * as insights from '../../api/management/insights';
import * as operations from '../../api/operations';
import * as profiles from '../../api/organizationProfile';
import * as organizations from '../../api/organizations';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { AdminOrganizationDetailPage } from './AdminOrganizationDetailPage';

vi.mock('../../api/organizationProfile');
vi.mock('../../api/organizations');
vi.mock('../../api/businessSettings');
vi.mock('../../api/management/insights');
vi.mock('../../api/operations');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([
    { id: 'o1', name: 'Saigon Live', initialManagerId: 'm', createdAt: '2030-01-05T00:00:00Z' },
  ]);
  vi.mocked(profiles.getAdminOrganizationProfile).mockResolvedValue(null as never);
  vi.mocked(organizations.getPlatformOrganizationMembers).mockResolvedValue([
    {
      accountId: 'a1',
      grants: ['MEMBERS'],
      active: true,
      membershipActive: true,
      email: 'boss@example.test',
      fullName: 'Lan Tran',
      role: 'ORGANIZER',
    },
  ]);
  vi.mocked(organizations.getPlatformOrganizationInvites).mockResolvedValue([]);
  vi.mocked(organizations.getSupportSessions).mockResolvedValue([
    {
      id: 's1',
      adminId: 'a1',
      adminName: 'Support Admin',
      adminEmail: 'admin@example.test',
      startedAt: '2030-05-10T12:00:00Z',
      lastSeenAt: '2030-05-10T12:05:00Z',
    },
  ]);
  vi.mocked(insights.getOrganizationStats).mockResolvedValue([
    { organizationId: 'o1', liveEvents: 2, orders: 14, netSales: 3500000 },
  ]);
  vi.mocked(operations.getOperationsEvents).mockResolvedValue({
    content: [
      {
        id: 'e1',
        title: 'Autumn Concert',
        nextStartsAt: null,
        lifecycle: 'LIVE',
        sales: 'ON_SALE',
      },
    ],
    totalElements: 1,
    totalPages: 1,
    number: 0,
    size: 50,
  } as never);
});

function renderPage(search = '') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/organizations/o1' + search]}>
        <Routes>
          <Route
            path="/admin/organizations/:organizationId"
            element={<AdminOrganizationDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('admin organization detail', () => {
  it('shows the summary header with figures and the overview tab', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Saigon Live' })).toBeVisible();
    expect(screen.getByText('Live events')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open workspace as support' })).toBeVisible();
  });

  it('lists the support sessions Identity returns as a plain array', async () => {
    renderPage('?tab=sessions');
    expect(await screen.findByText('Support Admin')).toBeVisible();
  });

  it('lists the organization events with their badges', async () => {
    renderPage('?tab=events');
    expect(await screen.findByText('Autumn Concert')).toBeVisible();
    expect(screen.getByText('Live', { selector: '.tb-badge' })).toBeVisible();
    expect(operations.getOperationsEvents).toHaveBeenCalledWith(
      'admin',
      expect.objectContaining({ organizationId: 'o1' }),
      expect.anything(),
    );
  });

  it('asks for confirmation, with an explanation, before locking a member', async () => {
    vi.mocked(organizations.setOrganizationMemberActivity).mockResolvedValue(undefined as never);
    renderPage('?tab=members');
    fireEvent.click(await screen.findByRole('button', { name: 'Lock' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/organizer workspace/);
    expect(organizations.setOrganizationMemberActivity).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Lock' }));
    await waitFor(() =>
      expect(organizations.setOrganizationMemberActivity).toHaveBeenCalledWith('o1', 'a1', false),
    );
  });

  it('changes whether the organization may sell tickets', async () => {
    vi.mocked(settings.getSalesPermission).mockResolvedValue({
      organizationId: 'o1',
      enabled: false,
      effective: false,
    });
    vi.mocked(settings.setSalesPermission).mockResolvedValue({
      data: { organizationId: 'o1', enabled: true, effective: true },
      message: 'ok',
    });
    renderPage('?tab=settings');
    fireEvent.click(await screen.findByRole('switch', { name: /May sell tickets/ }));
    expect(settings.setSalesPermission).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Allow sales' }));
    await waitFor(() => expect(settings.setSalesPermission).toHaveBeenCalledWith('o1', true));
    expect(await screen.findByRole('switch', { name: /May sell tickets/ })).toBeChecked();
  });
});
