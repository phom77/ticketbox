import { fireEvent, render, screen, within } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { formatDateRange } from './dateRange';
import { DateRangePopover } from './DateRangePopover';

function Harness({
  onApply = vi.fn(),
  onCancel = vi.fn(),
  validate,
}: {
  onApply?: (range: { from: string; to: string }) => void;
  onCancel?: () => void;
  validate?: (range: { from: string; to: string }) => string | undefined;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={anchor}>
        <button type="button">Custom</button>
      </div>
      <DateRangePopover
        open
        anchorRef={anchor}
        value={{ from: '2026-12-01', to: '2026-12-10' }}
        validate={validate}
        onApply={onApply}
        onCancel={onCancel}
      />
    </>
  );
}

describe('DateRangePopover', () => {
  it('formats a range for a control label', () => {
    expect(formatDateRange({ from: '2026-12-01', to: '2026-12-10' }, 'en')).toBe(
      'Dec 1 – Dec 10, 2026',
    );
    expect(formatDateRange({ from: '2026-12-01', to: '2026-12-01' }, 'en')).toBe('Dec 1, 2026');
  });

  it('applies the chosen range and moves the end when the start passes it', () => {
    const onApply = vi.fn();
    render(<Harness onApply={onApply} />);
    expect(screen.getByRole('dialog', { name: 'Choose a date range' })).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole('group', { name: 'From' })).getByRole('button', {
        name: /December 15, 2026/,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith({ from: '2026-12-15', to: '2026-12-15' });
  });

  it('cancels on Escape and on the Cancel button', () => {
    const onCancel = vi.fn();
    render(<Harness onCancel={onCancel} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('disables Apply and explains when the range is not valid', () => {
    render(<Harness validate={() => 'Too long'} />);
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Too long');
  });
});
