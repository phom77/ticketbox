import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SegmentedControl, Tabs } from './SegmentedControl';

function Period() {
  const [value, setValue] = useState<'7' | '30'>('7');
  return (
    <SegmentedControl
      label="Period"
      value={value}
      onChange={setValue}
      options={[
        { value: '7', label: '7 days' },
        { value: '30', label: '30 days', count: 4 },
      ]}
    />
  );
}

describe('SegmentedControl', () => {
  it('is a radio group with one tab stop that arrow keys move', () => {
    render(<Period />);
    const group = screen.getByRole('radiogroup', { name: 'Period' });
    const [first, second] = screen.getAllByRole('radio');
    expect(first).toHaveAttribute('aria-checked', 'true');
    expect(first).toHaveAttribute('tabindex', '0');
    expect(second).toHaveAttribute('tabindex', '-1');
    first.focus();
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Tabs', () => {
  it('links each tab to its panel', () => {
    render(
      <Tabs
        label="Event"
        idPrefix="event"
        value="sales"
        onChange={() => undefined}
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'sales', label: 'Sales' },
        ]}
      />,
    );
    const tab = screen.getByRole('tab', { name: 'Sales' });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(tab).toHaveAttribute('aria-controls', 'event-sales');
  });
});
