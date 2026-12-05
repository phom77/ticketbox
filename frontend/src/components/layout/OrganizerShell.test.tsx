import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as operations from '../../api/operations';
import * as refunds from '../../api/refundRequests';
import type { OrganizationGrant } from '../../api/organizations';
import { resetNavLayoutForTests } from '../../hooks/useNavLayoutPreference';
import { resetThemeForTests } from '../../hooks/useThemePreference';
import { OrganizerShell } from './OrganizerShell';

vi.mock('../../api/operations');
vi.mock('../../api/refundRequests');
const choose = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({
  grants: [] as string[],
  support: false,
  role: 'ORGANIZER',
}));
vi.mock('../../features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', fullName: 'Lan Pham', role: state.role }, logout: vi.fn() }),
}));
vi.mock('../../features/organizations/OrganizationProvider', () => ({
  useOrganization: () => ({
    memberships: [{ id: 'o1', name: 'Saigon Sound', grants: state.grants, support: state.support }],
    selected: { id: 'o1', name: 'Saigon Sound', grants: state.grants, support: state.support },
    loading: false,
    error: '',
    choose,
    reload: vi.fn(),
  }),
}));

function renderShell(grants: OrganizationGrant[], entry: string | object = '/organizer') {
  state.grants = grants;
  return render(
    <MemoryRouter initialEntries={[entry as string]}>
      <Routes>
        <Route path="/organizer" element={<OrganizerShell />}>
          <Route index element={<p>Overview body</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('OrganizerShell navigation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    // The sidebar lists every destination at once, so the test needs no overflow menu.
    window.localStorage.setItem('ticketbox.workspace.navLayout', 'sidebar');
    resetNavLayoutForTests();
    resetThemeForTests();
    state.support = false;
    state.role = 'ORGANIZER';
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.mocked(operations.getOperationsEvents).mockResolvedValue({
      content: [],
      totalElements: 2,
    } as never);
    vi.mocked(refunds.getOrganizerRefundRequests).mockResolvedValue({
      content: [],
      totalElements: 5,
    } as never);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows every destination with counts for a member with all grants', async () => {
    renderShell(['EVENTS', 'FINANCE', 'MEMBERS']);
    for (const name of ['Dashboard', 'Orders', 'Reports', 'Members', 'Settings'])
      expect(screen.getAllByRole('link', { name: new RegExp(name) }).length).toBeGreaterThan(0);
    expect(await screen.findByRole('link', { name: /Events.*2 waiting/ })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Refunds.*5 waiting/ })).toBeVisible();
    expect(operations.getOperationsEvents).toHaveBeenCalledWith(
      'organizer',
      { status: 'CHANGES_REQUESTED', size: 1 },
      expect.anything(),
    );
    expect(screen.getByText('Overview body')).toBeVisible();
  });

  it('hides destinations the grants do not allow and skips their counts', async () => {
    renderShell(['MEMBERS']);
    await waitFor(() => expect(screen.getAllByRole('link', { name: /Members/ }).length).toBe(1));
    for (const name of ['Events', 'Orders', 'Refunds', 'Reports'])
      expect(screen.queryByRole('link', { name })).toBeNull();
    expect(operations.getOperationsEvents).not.toHaveBeenCalled();
    expect(refunds.getOrganizerRefundRequests).not.toHaveBeenCalled();
  });

  it('shows Reports for an events-only member but no finance destinations', () => {
    renderShell(['EVENTS']);
    expect(screen.getByRole('link', { name: 'Reports' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Orders' })).toBeNull();
  });

  it('switches organization only once the navigation has landed', async () => {
    choose.mockClear();
    renderShell(['EVENTS'], { pathname: '/organizer', state: { switchOrganization: 'o2' } });
    await waitFor(() => expect(choose).toHaveBeenCalledWith('o2'));
  });

  it('shows the support banner and the admin link while acting as support', () => {
    state.support = true;
    state.role = 'ADMIN';
    renderShell(['EVENTS', 'FINANCE', 'MEMBERS']);
    expect(screen.getByText('Acting for Saigon Sound as TicketBox support')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to admin' })).toHaveAttribute('href', '/admin');
  });
});
