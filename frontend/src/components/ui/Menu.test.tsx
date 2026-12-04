import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Menu } from './Menu';

describe('Menu', () => {
  it('opens from the keyboard, runs an action and returns focus', () => {
    const onSelect = vi.fn();
    render(
      <MemoryRouter>
        <Menu
          label="Actions"
          items={[
            { value: 'retry', label: 'Retry' },
            { value: 'void', label: 'Void', destructive: true },
          ]}
          onSelect={onSelect}
        />
      </MemoryRouter>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = screen.getByRole('menu');
    expect(screen.getByRole('menuitem', { name: 'Retry' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Void' })).toHaveFocus();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Void' }));
    expect(onSelect).toHaveBeenCalledWith('void');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape and marks the current page link', () => {
    render(
      <MemoryRouter>
        <Menu
          label="More"
          items={[{ value: 'users', label: 'Users', to: '/admin/users', current: true }]}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitem', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
