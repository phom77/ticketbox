import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'a', fullName: 'Ada Admin', role: 'ADMIN', email: 'a@x.test' },
    logout: vi.fn(),
  }),
}));
vi.mock('../../features/organizations/OrganizationProvider', () => ({
  useOrganization: () => null,
}));
const counts = vi.hoisted(() => ({ review: 3, support: 2, refunds: 0 }));
vi.mock('../../pages/admin/useAdminQueueCounts', () => ({
  useAdminQueueCounts: () => counts,
}));

import { OperationsLayout } from './OperationsLayout';

beforeEach(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

describe('admin navigation', () => {
  it('is one flat list with counts and no event submenu', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/event-review']}>
        <Routes>
          <Route path="/admin" element={<OperationsLayout mode="admin" />}>
            <Route path="event-review" element={<p>Review page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Management navigation' });
    await waitFor(() => expect(within(nav).getAllByRole('link').length).toBeGreaterThan(8));
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent?.replace(/\d+ waiting|\d+$/, '').trim()),
    ).toEqual([
      'Dashboard',
      'Events',
      'Review queue',
      'Live operations',
      'Orders',
      'Support cases',
      'Refund requests',
      'Reports',
      'Organizations',
      'Users',
      'Notifications',
      'Settings',
    ]);
    expect(within(nav).getByRole('link', { name: /Review queue/ })).toHaveTextContent('3 waiting');
    expect(within(nav).getByRole('link', { name: /Refund requests/ })).not.toHaveTextContent(
      'waiting',
    );
    expect(within(nav).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Events navigation' })).not.toBeInTheDocument();
  });
});
