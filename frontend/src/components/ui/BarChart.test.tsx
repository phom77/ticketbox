import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BarChart } from './BarChart';

describe('BarChart', () => {
  it('keeps every row in the data table but thins long axes', () => {
    const categories = Array.from({ length: 30 }, (_, index) => `Day ${index + 1}`);
    const { container } = render(
      <BarChart
        label="Sales"
        categories={categories}
        axisLabels={categories.map((_, index) => String(index + 1))}
        series={[{ key: 'a', label: 'A', tone: 'primary', values: categories.map((_, i) => i) }]}
      />,
    );
    expect(container.querySelectorAll('tbody tr')).toHaveLength(30);
    const shown = container.querySelectorAll('.tb-chart-xlabel').length;
    expect(shown).toBeGreaterThan(5);
    expect(shown).toBeLessThan(30);
    expect(container.querySelector('.tb-chart-xlabel')?.textContent).toBe('1');
  });

  it('shows exact values in a tooltip on keyboard focus and labels the y axis', () => {
    const { container } = render(
      <BarChart
        label="Sales"
        categories={['Mon', 'Tue']}
        series={[
          { key: 'a', label: 'Gross', values: [1200, 3400] },
          { key: 'b', label: 'Rate', type: 'line', values: [10, 20] },
        ]}
        formatValue={(value) => `$${value}`}
      />,
    );
    expect(container.querySelectorAll('.tb-chart-tick').length).toBeGreaterThan(2);
    expect(container.querySelector('.tb-chart-legend')?.textContent).toContain('Rate');
    const hits = container.querySelectorAll('.tb-chart-hit');
    expect(hits[1].getAttribute('aria-label')).toBe('Tue, Gross: $3400, Rate: $20');
    fireEvent.focus(hits[1]);
    expect(container.querySelector('.tb-chart-tooltip')?.textContent).toContain('$3400');
    fireEvent.blur(hits[1]);
    expect(container.querySelector('.tb-chart-tooltip')).toBeNull();
  });
});
