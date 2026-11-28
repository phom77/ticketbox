import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OverflowMenu } from './OverflowMenu';

describe('OverflowMenu', () => {
  it('opens on click, runs an item and closes', async () => {
    const run = vi.fn();
    render(
      <OverflowMenu label="More">
        <button type="button" role="menuitem" onClick={run}>
          Duplicate
        </button>
      </OverflowMenu>,
    );
    const trigger = screen.getByRole('button', { name: 'More' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(run).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes on Escape and returns focus to the button', async () => {
    render(
      <OverflowMenu label="More">
        <button type="button" role="menuitem">
          One
        </button>
        <button type="button" role="menuitem">
          Two
        </button>
      </OverflowMenu>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
  });
});
