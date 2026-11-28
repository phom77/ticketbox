import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TrendChart, type TrendPoint } from './TrendChart';
import { niceTicks } from './trendScale';

const points = (money: boolean): TrendPoint[] =>
  [
    { key: 'a', axis: '01/12', label: '1 Dec', tickets: 2, revenue: 200000 },
    { key: 'b', axis: '02/12', label: '2 Dec', tickets: 5, revenue: 500000 },
  ].map((point) => (money ? point : { ...point, revenue: undefined }));

describe('TrendChart', () => {
  it('reads out the active point and moves it with the arrow keys', () => {
    render(<TrendChart points={points(false)} />);
    const readout = document.querySelector('.trend-readout') as HTMLElement;
    expect(readout).toHaveTextContent('2 Dec');
    const chart = screen.getByRole('group');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(readout).toHaveTextContent('1 Dec');
    expect(readout).toHaveTextContent('2');
    fireEvent.keyDown(chart, { key: 'End' });
    expect(readout).toHaveTextContent('2 Dec');
  });

  it('offers the revenue series only with revenue data', () => {
    const { rerender } = render(<TrendChart points={points(false)} />);
    expect(screen.queryByRole('button', { name: /revenue/i })).toBeNull();
    rerender(<TrendChart points={points(true)} />);
    const revenue = screen.getByRole('button', { name: /revenue/i });
    fireEvent.click(revenue);
    expect(revenue).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.trend-readout')).toHaveTextContent(/500/);
  });

  it('formats revenue in the display currency', () => {
    render(
      <TrendChart
        points={points(true)}
        money={{ convert: (vnd) => vnd / 25000, format: (usd) => `$${usd.toFixed(2)}` }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /revenue/i }));
    expect(document.querySelector('.trend-readout')).toHaveTextContent('$20.00');
  });

  it('keeps negative buckets inside the plot and draws a zero line', () => {
    render(
      <TrendChart
        points={[
          { key: 'a', axis: '01/12', label: '1 Dec', tickets: 4 },
          { key: 'b', axis: '02/12', label: '2 Dec', tickets: -3 },
          { key: 'c', axis: '03/12', label: '3 Dec', tickets: 0 },
        ]}
      />,
    );
    const svg = document.querySelector('svg.trend-chart') as SVGElement;
    const bottom = Number(svg.getAttribute('height'));
    const heights = Array.from(document.querySelectorAll('circle')).map((c) =>
      Number(c.getAttribute('cy')),
    );
    expect(heights).toHaveLength(3);
    for (const y of heights) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(bottom);
    }
    const zero = Number(screen.getByTestId('zero-line').getAttribute('y1'));
    expect(heights[1]).toBeGreaterThan(zero);
    expect(heights[0]).toBeLessThan(zero);
    expect(heights[2]).toBeCloseTo(zero);
  });

  it('thins the time axis for many buckets instead of crowding it', () => {
    const many = Array.from({ length: 168 }, (_, index) => ({
      key: String(index),
      axis: `${index}h`,
      label: `hour ${index}`,
      tickets: index % 5,
    }));
    render(<TrendChart points={many} />);
    const labels = Array.from(document.querySelectorAll('text.trend-axis')).filter((node) =>
      /h$/.test(node.textContent ?? ''),
    );
    expect(labels.length).toBeGreaterThan(1);
    expect(labels.length).toBeLessThanOrEqual(12);
    expect(document.querySelectorAll('circle')).toHaveLength(1);
  });

  it('shows an empty state instead of a flat line when nothing sold', () => {
    render(
      <TrendChart
        points={[
          { key: 'a', axis: '01/12', label: '1 Dec', tickets: 0, revenue: 0 },
          { key: 'b', axis: '02/12', label: '2 Dec', tickets: 0, revenue: 0 },
        ]}
      />,
    );
    expect(screen.getByText(/no sales/i)).toBeInTheDocument();
    expect(document.querySelector('svg.trend-chart')).toBeNull();
  });

  it('shows an empty state without points', () => {
    render(<TrendChart points={[]} />);
    expect(screen.getByText(/no sales/i)).toBeInTheDocument();
  });

  it('measures the frame when it appears after an empty state', () => {
    const observed: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(element: Element) {
          observed.push(element);
        }
        disconnect() {}
      },
    );
    try {
      const { rerender } = render(<TrendChart points={[]} />);
      expect(observed).toHaveLength(0);
      rerender(<TrendChart points={points(false)} />);
      expect(observed).toHaveLength(1);
      expect(observed[0]).toHaveClass('trend-frame');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('marks converted amounts as approximate and names the currency', () => {
    render(
      <TrendChart
        points={points(true)}
        money={{
          convert: (vnd) => vnd / 25000,
          format: (usd) => `$${usd.toFixed(2)}`,
          unit: 'USD',
          approximate: true,
        }}
      />,
    );
    const revenue = screen.getByRole('button', { name: /revenue \(usd\)/i });
    fireEvent.click(revenue);
    expect(document.querySelector('.trend-readout')).toHaveTextContent('≈ $20.00');
    expect(document.querySelector('.trend-unit')).toHaveTextContent('USD');
  });

  it('announces only keyboard moves and keeps the tooltip after a touch tap', () => {
    render(<TrendChart points={points(false)} />);
    const readout = document.querySelector('.trend-readout') as HTMLElement;
    expect(readout).toHaveAttribute('aria-live', 'off');
    fireEvent.keyDown(screen.getByRole('group'), { key: 'ArrowLeft' });
    expect(readout).toHaveAttribute('aria-live', 'polite');
    const svg = document.querySelector('svg.trend-chart') as SVGElement;
    fireEvent.pointerEnter(svg, { pointerType: 'touch' });
    fireEvent.pointerLeave(svg, { pointerType: 'touch' });
    expect(document.querySelector('.trend-tooltip')).not.toBeNull();
  });

  it('rounds the scale to readable ticks that include zero', () => {
    expect(niceTicks(0, 7, true)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(0, 1, true)).toEqual([0, 1]);
    expect(niceTicks(-3, 4, true)[0]).toBeLessThanOrEqual(-3);
    expect(niceTicks(0, 2500000, false).slice(-1)[0]).toBeGreaterThanOrEqual(2500000);
  });
});
