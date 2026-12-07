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

  it('plots a secondary-axis series on its own right-hand scale with its own format', () => {
    const { container } = render(
      <BarChart
        label="Sales"
        categories={['Mon', 'Tue']}
        series={[
          { key: 'a', label: 'Tickets', values: [10, 20] },
          {
            key: 'b',
            label: 'Net sales',
            type: 'line',
            axis: 'secondary',
            values: [1_000_000, 4_000_000],
            format: (value) => `${value / 1_000_000}M`,
          },
        ]}
        formatSecondaryAxis={(value) => `${value / 1_000_000}M`}
      />,
    );
    const right = container.querySelectorAll('.tb-chart-tick[data-side="end"]');
    expect(right.length).toBe(container.querySelectorAll('.tb-chart-grid, .tb-chart-axis').length);
    expect(container.querySelectorAll('.tb-chart-hit')[1].getAttribute('aria-label')).toBe(
      'Tue, Tickets: 20, Net sales: 4M',
    );
  });

  it('keeps negative values inside the plot, with zero on the same gridline for both axes', () => {
    const { container } = render(
      <BarChart
        label="Sales"
        categories={['Mon', 'Tue', 'Wed']}
        height={280}
        series={[
          { key: 'net', label: 'Net sales', values: [150, 0, 40] },
          {
            key: 'tickets',
            label: 'Net tickets',
            type: 'line',
            axis: 'secondary',
            values: [6, -4, 2],
          },
        ]}
      />,
    );
    const ys = [...container.querySelectorAll('.tb-chart-line circle')].map((circle) =>
      Number(circle.getAttribute('cy')),
    );
    const axis = container.querySelector('.tb-chart-axis');
    const zero = Number(axis?.getAttribute('y1'));
    const bottom = Math.max(
      ...[...container.querySelectorAll('.tb-chart-grid, .tb-chart-axis')].map((line) =>
        Number(line.getAttribute('y1')),
      ),
    );
    ys.forEach((y) => {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(bottom + 0.01);
    });
    // Tuesday's -4 tickets sits below the zero line, where the 0-sales bar is.
    expect(ys[1]).toBeGreaterThan(zero);
    expect(ys[0]).toBeLessThan(zero);
    const right = [...container.querySelectorAll('.tb-chart-tick[data-side="end"]')].map(
      (tick) => tick.textContent,
    );
    expect(right.some((label) => label?.startsWith('-'))).toBe(true);
  });
});
