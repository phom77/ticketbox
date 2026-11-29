import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as profiles from '../../api/organizationProfile';
import * as organizations from '../../api/organizations';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { AdminOrganizationDetailPage } from './AdminOrganizationDetailPage';

vi.mock('../../api/organizationProfile');
vi.mock('../../api/organizations');

beforeEach(() => vi.resetAllMocks());

describe('admin organization detail', () => {
  it('lists the support sessions Identity returns as a plain array', async () => {
    vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([
      { id: 'o1', name: 'Saigon Live', initialManagerId: 'm' },
    ]);
    vi.mocked(profiles.getAdminOrganizationProfile).mockResolvedValue(null as never);
    vi.mocked(organizations.getPlatformOrganizationMembers).mockResolvedValue([]);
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
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/admin/organizations/o1']}>
          <Routes>
            <Route
              path="/admin/organizations/:organizationId"
              element={<AdminOrganizationDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Saigon Live' })).toBeVisible();
    expect(screen.getByText('Support Admin')).toBeVisible();
  });
});
