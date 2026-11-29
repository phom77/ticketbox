import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as organizations from '../../api/organizations';
import {
  OrganizationProvider,
  RequireOrganizationMembership,
  useOrganization,
} from './OrganizationProvider';

vi.mock('../../api/organizations');
const auth = vi.hoisted(() => ({ role: 'ADMIN' }));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', role: auth.role }, logout: vi.fn() }),
}));

const membership = (id: string, support = false) => ({
  id,
  name: 'Org ' + id,
  grants: ['MEMBERS', 'EVENTS', 'FINANCE', 'ADMISSION'] as organizations.OrganizationGrant[],
  support,
});

function Probe() {
  const organization = useOrganization();
  const location = useLocation();
  return (
    <p>
      {organization?.selected
        ? organization.selected.id + ':' + organization.selected.support
        : 'none'}
      {' @ '}
      {location.pathname + location.search}
    </p>
  );
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/organizer/*"
          element={
            <OrganizationProvider>
              <RequireOrganizationMembership>
                <Probe />
              </RequireOrganizationMembership>
            </OrganizationProvider>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  auth.role = 'ADMIN';
});

describe('organization provider support access', () => {
  it('selects the organization from the deep link, then removes the parameter', async () => {
    vi.mocked(organizations.getOrganizationMemberships).mockResolvedValue([
      membership('a', true),
      membership('b', true),
    ]);
    renderAt('/organizer/events/new?organization=b&show=p1');
    await waitFor(() =>
      expect(screen.getByText('b:true @ /organizer/events/new?show=p1')).toBeVisible(),
    );
  });

  it('ignores a deep link to an organization that is not available', async () => {
    vi.mocked(organizations.getOrganizationMemberships).mockResolvedValue([membership('a')]);
    renderAt('/organizer?organization=zzz');
    await waitFor(() => expect(screen.getByText('a:false @ /organizer')).toBeVisible());
  });

  it('sends an admin without approved organizations to Organizations', async () => {
    vi.mocked(organizations.getOrganizationMemberships).mockResolvedValue([]);
    renderAt('/organizer');
    expect(await screen.findByText('No approved organizations')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to organizations' })).toHaveAttribute(
      'href',
      '/admin/organizations',
    );
  });
});
