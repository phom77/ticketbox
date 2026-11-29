import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActionMenu } from './ActionMenu';

function setup(onSelect = vi.fn()) {
  render(
    <>
      <ActionMenu
        variant="overflow"
        label="More"
        onSelect={onSelect}
        options={[
          { value: 'one', label: 'One' },
          { value: 'two', label: 'Two' },
          { value: 'three', label: 'Three' },
        ]}
      />
      <button type="button">After</button>
    </>,
  );
  return onSelect;
}

describe('ActionMenu', () => {
  it('opens on click, runs an item and closes', async () => {
    const run = setup();
    const trigger = screen.getByRole('button', { name: 'More' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Two' }));
    expect(run).toHaveBeenCalledWith('two');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it.each(['{ArrowDown}', '{Enter}', ' '])(
    'opens from the focused trigger with %s and focuses the first item',
    async (key) => {
      setup();
      screen.getByRole('button', { name: 'More' }).focus();
      await userEvent.keyboard(key);
      expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
    },
  );

  it('moves with arrows, Home and End', async () => {
    setup();
    screen.getByRole('button', { name: 'More' }).focus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Three' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
  });

  it('closes on Escape without reaching parents and returns focus', async () => {
    const parentKey = vi.fn();
    render(
      <div onKeyDown={parentKey}>
        <ActionMenu
          variant="overflow"
          label="More"
          onSelect={vi.fn()}
          options={[{ value: 'a', label: 'A' }]}
        />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.keyboard('{ArrowDown}');
    parentKey.mockClear();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
    expect(parentKey).not.toHaveBeenCalled();
  });

  it('closes on Tab and moves on to the next control', async () => {
    setup();
    screen.getByRole('button', { name: 'More' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('closes when focus moves elsewhere', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    act(() => screen.getByRole('button', { name: 'After' }).focus());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
