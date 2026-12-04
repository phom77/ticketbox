import { fireEvent, render, screen } from '@testing-library/react';
import { LayoutDashboard, Receipt, Users } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetNavLayoutForTests } from '../../hooks/useNavLayoutPreference';
import { resetThemeForTests } from '../../hooks/useThemePreference';
import { AppShell } from './AppShell';

function stubWidth(narrow: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: narrow && query.includes('max-width'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function renderShell(path = '/admin/orders') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell
        brandLabel="Admin"
        homeTo="/admin"
        moreLabel="More"
        navigation={[
          { key: 'home', to: '/admin', end: true, icon: LayoutDashboard, label: 'Dashboard' },
          {
            key: 'orders',
            to: '/admin/orders',
            icon: Receipt,
            label: 'Orders',
            count: 3,
            countLabel: '3 waiting',
          },
        ]}
        more={[{ key: 'users', to: '/admin/users', icon: Users, label: 'Users' }]}
        user={{ name: 'Minh Tran', role: 'Administrator' }}
        onLogout={() => undefined}
      >
        <p>Page body</p>
      </AppShell>
    </MemoryRouter>,
  );
}

describe('AppShell', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetNavLayoutForTests();
    resetThemeForTests();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows the top pill bar with the current page and counts', () => {
    stubWidth(false);
    const { container } = renderShell();
    expect(container.querySelector('.tb-shell')).toHaveAttribute('data-nav', 'top');
    const orders = screen.getByRole('link', { name: /Orders/ });
    expect(orders).toHaveAttribute('aria-current', 'page');
    // The closed drawer repeats the navigation, so the count label appears more than once.
    expect(screen.getAllByText('3 waiting').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-haspopup', 'menu');
    expect(screen.getByRole('main')).toHaveTextContent('Page body');
  });

  it('switches to the sidebar from the account menu and remembers it', () => {
    stubWidth(false);
    const { container } = renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Account menu for Minh Tran' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sidebar' }));
    expect(container.querySelector('.tb-shell')).toHaveAttribute('data-nav', 'sidebar');
    expect(screen.getByRole('complementary')).toHaveTextContent('Users');
    expect(window.localStorage.getItem('ticketbox.workspace.navLayout')).toBe('sidebar');
  });

  it('uses a navigation drawer on narrow screens', () => {
    stubWidth(true);
    renderShell();
    expect(screen.getByRole('button', { name: 'Open navigation' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });
});
