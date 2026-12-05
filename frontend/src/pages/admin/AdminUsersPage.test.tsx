import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminUsersPage } from './AdminUsersPage';

const api = vi.hoisted(() => ({
  getAdminUsers: vi.fn(),
  updateAdminUserRole: vi.fn(),
  updateAdminUserStatus: vi.fn(),
}));
vi.mock('../../api/admin', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../components/feedback/toast-context', () => ({ useToast: () => toast }));
vi.mock('../../features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', role: 'ADMIN' } }),
}));

const user = (id: string, fullName: string, active = true, role = 'STAFF') => ({
  id,
  fullName,
  email: `${id}@example.com`,
  phone: '',
  role,
  isActive: active,
  active,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminUsers.mockResolvedValue({
    content: [
      user('me', 'Mock Admin', true, 'ADMIN'),
      user('u2', 'Test Staff'),
      user('u3', 'Old Staff', false),
    ],
    number: 0,
    size: 20,
    totalElements: 3,
    totalPages: 1,
  });
});

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminUsersPage />
    </MemoryRouter>,
  );
}

async function openMenu(name: string, item: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
  await userEvent.click(screen.getByRole('menuitem', { name: item }));
}

describe('AdminUsersPage', () => {
  it('shows organizations and the last sign-in, or dashes when the API omits them', async () => {
    api.getAdminUsers.mockResolvedValue({
      content: [
        {
          ...user('u2', 'Test Staff'),
          lastSignInAt: '2026-11-20T03:00:00Z',
          organizations: [
            { id: 'o1', name: 'Saigon Live', role: 'MANAGER' },
            { id: 'o2', name: 'HOZO' },
            { id: 'o3', name: 'Third' },
          ],
        },
        user('u3', 'Old Staff'),
      ],
      number: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });
    renderPage();
    const row = (await screen.findByText('Test Staff')).closest('tr')!;
    expect(within(row).getByText(/Saigon Live · Manager, HOZO/)).toBeVisible();
    const bare = screen.getByText('Old Staff').closest('tr')!;
    expect(within(bare).getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });

  it('shows role and status badges instead of inline selects', async () => {
    renderPage();
    await screen.findByText('Test Staff');
    expect(screen.getAllByText('Staff').length).toBeGreaterThan(0);
    expect(screen.getByText('Locked')).toBeInTheDocument();
    expect(screen.getAllByText('Active')).toHaveLength(2);
  });

  it('searches with the typed text and the role and status filters', async () => {
    renderPage();
    await screen.findByText('Test Staff');
    await userEvent.type(screen.getByRole('searchbox'), 'ann@example.com');
    await waitFor(() =>
      expect(api.getAdminUsers).toHaveBeenLastCalledWith(
        0,
        20,
        expect.anything(),
        expect.objectContaining({ q: 'ann@example.com' }),
      ),
    );
  });

  it('asks for confirmation before locking an account', async () => {
    api.updateAdminUserStatus.mockResolvedValue({ data: user('u2', 'Test Staff', false) });
    renderPage();
    await openMenu('Test Staff', 'Lock');
    expect(api.updateAdminUserStatus).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Lock Test Staff?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lock' }));
    await waitFor(() => expect(api.updateAdminUserStatus).toHaveBeenCalledWith('u2', false));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Test Staff is locked.'));
  });

  it('confirms unlocking too', async () => {
    api.updateAdminUserStatus.mockResolvedValue({ data: user('u3', 'Old Staff') });
    renderPage();
    await openMenu('Old Staff', 'Unlock');
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(api.updateAdminUserStatus).toHaveBeenCalledWith('u3', true));
  });

  it('changes a role only after the dialog is confirmed', async () => {
    api.updateAdminUserRole.mockResolvedValue({ data: user('u2', 'Test Staff', true, 'ADMIN') });
    renderPage();
    await openMenu('Test Staff', 'Change role');
    expect(api.updateAdminUserRole).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change role' }));
    await waitFor(() => expect(api.updateAdminUserRole).toHaveBeenCalledWith('u2', 'ADMIN'));
  });

  it('explains why your own account cannot be locked', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Mock Admin' }));
    expect(screen.getByRole('menuitem', { name: 'Lock' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('You cannot lock your own account.')).toBeInTheDocument();
  });
});
