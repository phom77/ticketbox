import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as organizations from '../../api/organizations';
import {
  OrganizationProvider,
  RequireOrganizationGrant,
  RequireOrganizationMembership,
  useOrganization,
} from './OrganizationProvider';

vi.mock('../../api/organizations', async (original) => ({
  ...(await original<typeof import('../../api/organizations')>()),
  getOrganizationMemberships: vi.fn(),
}));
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

describe('organization access states', () => {
  it('shows next steps when the account has no organization', async () => {
    auth.role = 'ORGANIZER';
    vi.mocked(organizations.getOrganizationMemberships).mockResolvedValue([]);
    renderAt('/organizer');
    expect(await screen.findByText('No active organization')).toBeVisible();
    expect(screen.getByText('Open the invitation link from your email.')).toBeVisible();
    expect(
      screen.getByText('Ask TicketBox for a partner link to register your organization.'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  it('offers a retry when the organizations cannot be loaded', async () => {
    auth.role = 'ORGANIZER';
    vi.mocked(organizations.getOrganizationMemberships).mockRejectedValue(
      new Error('Network down'),
    );
    renderAt('/organizer');
    expect(await screen.findByText('Network down')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
  });

  it('names the missing permission and offers an organization that has it', async () => {
    auth.role = 'ORGANIZER';
    vi.mocked(organizations.getOrganizationMemberships).mockResolvedValue([
      { ...membership('a'), grants: ['EVENTS'] },
      { ...membership('b'), grants: ['FINANCE'] },
    ]);
    render(
      <MemoryRouter initialEntries={['/organizer/orders']}>
        <OrganizationProvider>
          <RequireOrganizationMembership>
            <RequireOrganizationGrant grant="FINANCE">
              <p>Orders body</p>
            </RequireOrganizationGrant>
          </RequireOrganizationMembership>
        </OrganizationProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Needs: View orders and revenue')).toBeVisible();
    expect(screen.getByText(/Ask a member who manages members in Org a/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Org b' }));
    expect(await screen.findByText('Orders body')).toBeVisible();
  });
});
