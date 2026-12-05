import { render } from '@testing-library/react';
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
    expect(container.querySelectorAll('text')).toHaveLength(8);
    expect(container.querySelector('text')?.textContent).toBe('1');
  });
});
