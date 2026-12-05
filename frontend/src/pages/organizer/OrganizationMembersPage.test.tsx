import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../../api/client';
import type { OrganizationMember } from '../../api/organizations';
import { OrganizationMembersPage } from './OrganizationMembersPage';

const api = vi.hoisted(() => ({
  getOrganizationMembers: vi.fn(),
  getPendingOrganizationInvites: vi.fn(),
  createOrganizationInvites: vi.fn(),
  resendOrganizationInvite: vi.fn(),
  setOwnOrganizationMemberActivity: vi.fn(),
  updateOrganizationMember: vi.fn(),
}));
vi.mock('../../api/organizations', async (original) => ({
  ...(await original<typeof import('../../api/organizations')>()),
  ...api,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../components/feedback/toast-context', () => ({ useToast: () => toast }));
vi.mock('../../features/auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('../../features/organizations/OrganizationProvider', () => ({
  useOrganization: () => ({
    selected: { id: 'org-1', name: 'Dawn', grants: ['MEMBERS'] },
    reload: vi.fn(),
  }),
}));

const member = (changes: Partial<OrganizationMember>): OrganizationMember => ({
  accountId: 'a1',
  grants: ['EVENTS'],
  active: true,
  membershipActive: true,
  email: 'linh@example.test',
  fullName: 'Linh Tran',
  role: 'ORGANIZER',
  ...changes,
});

function open() {
  render(
    <MemoryRouter>
      <OrganizationMembersPage />
    </MemoryRouter>,
  );
}

async function openMenu(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
}

describe('OrganizationMembersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getOrganizationMembers.mockResolvedValue([
      member({}),
      member({
        accountId: 'me',
        fullName: 'Minh Anh',
        email: 'minh@example.test',
        grants: ['MEMBERS'],
      }),
      member({
        accountId: 'a3',
        fullName: 'Bao Le',
        email: 'bao@example.test',
        membershipActive: false,
        active: false,
      }),
    ]);
    api.getPendingOrganizationInvites.mockResolvedValue([
      { id: 'i1', email: 'new@example.test', expiresAt: '2026-12-20T00:00:00Z', delivered: false },
    ]);
  });

  it('lists members with status badges, a count and pending invitations', async () => {
    open();
    expect(await screen.findByText('Linh Tran')).toBeVisible();
    expect(screen.getByText('3 members')).toBeVisible();
    expect(screen.getByText('Inactive')).toBeVisible();
    expect(screen.getByText('Account locked')).toBeVisible();
    expect(screen.getByText('new@example.test')).toBeVisible();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No members match your search.')).toBeVisible();
  });

  it('edits permissions in a dialog that explains each grant', async () => {
    api.updateOrganizationMember.mockResolvedValue({});
    open();
    await openMenu('Linh Tran');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit permissions' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Scan tickets at the door/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Scan tickets/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save permissions' }));
    await waitFor(() =>
      expect(api.updateOrganizationMember).toHaveBeenCalledWith('org-1', 'a1', [
        'EVENTS',
        'ADMISSION',
      ]),
    );
  });

  it('deactivates a member after confirming and cannot deactivate yourself', async () => {
    api.setOwnOrganizationMemberActivity.mockResolvedValue({});
    open();
    await openMenu('Linh Tran');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Deactivate' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/this organization only/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() =>
      expect(api.setOwnOrganizationMemberActivity).toHaveBeenCalledWith('org-1', 'a1', false),
    );
  });

  it('cannot deactivate yourself', async () => {
    open();
    await openMenu('Minh Anh');
    expect(screen.getByRole('menuitem', { name: 'Deactivate' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('explains the last-manager conflict', async () => {
    api.setOwnOrganizationMemberActivity.mockRejectedValue(new ApiClientError('conflict', 409));
    open();
    await openMenu('Linh Tran');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Deactivate' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('last active manager')),
    );
  });

  it('invites by email and lists the outcome per address', async () => {
    api.createOrganizationInvites.mockResolvedValue([
      { email: 'x@example.test', outcome: 'QUEUED' },
    ]);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Invite member' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Work emails, one per line'), {
      target: { value: 'x@example.test' },
    });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Manage events/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create invitation' }));
    expect(await within(dialog).findByText('Email queued')).toBeVisible();
    expect(api.createOrganizationInvites).toHaveBeenCalledWith(
      'org-1',
      ['x@example.test'],
      ['EVENTS'],
    );
  });

  it('shows an error state with retry', async () => {
    api.getOrganizationMembers.mockRejectedValueOnce(new Error('down'));
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load members.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Linh Tran')).toBeVisible();
  });
});
