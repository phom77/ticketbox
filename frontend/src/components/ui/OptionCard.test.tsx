import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { OptionCardGroup } from './OptionCard';

function Chooser() {
  const [value, setValue] = useState<'a' | 'b' | 'c' | null>('a');
  return (
    <OptionCardGroup
      label="Mode"
      value={value}
      onChange={setValue}
      options={[
        { value: 'a', title: 'Seats', description: 'Pick seats', meta: 'Best for halls' },
        { value: 'b', title: 'Zones' },
        { value: 'c', title: 'Standing', disabled: true },
      ]}
    />
  );
}

describe('OptionCardGroup', () => {
  it('is a radio group with one tab stop', () => {
    render(<Chooser />);
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeVisible();
    const [seats, zones, standing] = screen.getAllByRole('radio');
    expect(seats).toHaveAttribute('aria-checked', 'true');
    expect(seats).toHaveAttribute('tabindex', '0');
    expect(zones).toHaveAttribute('tabindex', '-1');
    expect(standing).toBeDisabled();
    expect(screen.getByText('Best for halls')).toBeVisible();
  });

  it('moves the choice with arrow keys, skipping disabled cards', () => {
    render(<Chooser />);
    const group = screen.getByRole('radiogroup');
    const [seats, zones] = screen.getAllByRole('radio');
    seats.focus();
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(zones).toHaveFocus();
    expect(zones).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(seats).toHaveFocus();
  });

  it('selects on click', () => {
    render(<Chooser />);
    fireEvent.click(screen.getByRole('radio', { name: /Zones/ }));
    expect(screen.getByRole('radio', { name: /Zones/ })).toHaveAttribute('aria-checked', 'true');
  });
});
