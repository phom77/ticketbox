import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const user = (id: string, fullName: string, active = true) => ({
  id,
  fullName,
  email: `${id}@example.com`,
  phone: '',
  role: 'STAFF',
  isActive: active,
  active,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminUsers.mockResolvedValue({
    content: [user('me', 'Mock Admin'), user('u2', 'Test Staff'), user('u3', 'Old Staff', false)],
  });
});

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminUsersPage />
    </MemoryRouter>,
  );
}

describe('AdminUsersPage', () => {
  it('summarizes accounts with natural plural copy', async () => {
    renderPage();
    expect(await screen.findByText('3 accounts')).toBeInTheDocument();
    expect(screen.getByText('2 active')).toBeInTheDocument();
    expect(screen.getByText('1 locked')).toBeInTheDocument();
  });

  it('asks for confirmation before locking an account', async () => {
    api.updateAdminUserStatus.mockResolvedValue({ data: user('u2', 'Test Staff', false) });
    renderPage();
    await screen.findByText('Test Staff');
    fireEvent.click(screen.getAllByRole('button', { name: 'Lock' })[1]);
    expect(api.updateAdminUserStatus).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Lock Test Staff?');
  });

  it('locks only after the dialog is confirmed', async () => {
    api.updateAdminUserStatus.mockResolvedValue({ data: user('u2', 'Test Staff', false) });
    renderPage();
    await screen.findByText('Test Staff');
    fireEvent.click(screen.getAllByRole('button', { name: 'Lock' })[1]);
    const dialog = await screen.findByRole('alertdialog');
    const confirm = Array.from(dialog.querySelectorAll('button')).find(
      (button) => button.textContent === 'Lock',
    );
    fireEvent.click(confirm!);
    await waitFor(() => expect(api.updateAdminUserStatus).toHaveBeenCalledWith('u2', false));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Test Staff is locked.'));
  });

  it('unlocks without a dialog and blocks locking your own account', async () => {
    api.updateAdminUserStatus.mockResolvedValue({ data: user('u3', 'Old Staff') });
    renderPage();
    await screen.findByText('Old Staff');
    expect(screen.getAllByRole('button', { name: 'Lock' })[0]).toBeDisabled();
    expect(screen.getByText('You cannot lock your own account.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(api.updateAdminUserStatus).toHaveBeenCalledWith('u3', true));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
