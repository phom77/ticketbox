import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilterBar } from './FilterBar';

afterEach(() => vi.useRealTimers());

describe('FilterBar', () => {
  it('applies the search after a pause while typing', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<FilterBar search={{ value: '', onChange }} debounceMs={300} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'abc' },
    });
    act(() => void vi.advanceTimersByTime(200));
    expect(onChange).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(150));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('abc');
  });

  it('follows an outside reset of the search value', () => {
    const { rerender } = render(<FilterBar search={{ value: 'abc', onChange: vi.fn() }} />);
    expect(screen.getByRole('searchbox')).toHaveValue('abc');
    rerender(<FilterBar search={{ value: '', onChange: vi.fn() }} />);
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('shows chips, removes one and clears all', async () => {
    const remove = vi.fn();
    const clear = vi.fn();
    render(
      <FilterBar
        chips={[{ key: 'status', label: 'Status: Live', onRemove: remove }]}
        onClearAll={clear}
      >
        <span>slot</span>
      </FilterBar>,
    );
    expect(screen.getByText('slot')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter: Status: Live' }));
    expect(remove).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(clear).toHaveBeenCalled();
  });

  it('hides the chip list when no filter is active', () => {
    render(<FilterBar onClearAll={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });
});
