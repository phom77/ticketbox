import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KpiTile } from './KpiTile';

describe('KpiTile', () => {
  it('announces an increase against the previous period', () => {
    render(<KpiTile label="Net sales" value="₫1,000" change={0.125} />);
    expect(screen.getByText('Net sales')).toBeInTheDocument();
    expect(screen.getByText(/Up .* compared with the previous period/)).toBeInTheDocument();
    expect(document.querySelector('[data-outcome="good"]')).not.toBeNull();
  });

  it('treats a rise as bad when lower is better', () => {
    render(<KpiTile label="Refunds" value="4" change={0.2} lowerIsBetter />);
    expect(document.querySelector('[data-outcome="bad"]')).not.toBeNull();
  });

  it('announces a decrease, no change and missing data', () => {
    const { rerender } = render(<KpiTile label="Orders" value="3" change={-0.1} />);
    expect(screen.getByText(/Down .* compared with the previous period/)).toBeInTheDocument();
    rerender(<KpiTile label="Orders" value="3" change={0} />);
    expect(screen.getByText('No change compared with the previous period')).toBeInTheDocument();
    rerender(<KpiTile label="Orders" value="3" change={null} />);
    expect(screen.getByText('No data for the previous period')).toBeInTheDocument();
  });

  it('draws a sparkline only for two or more points', () => {
    const { container, rerender } = render(<KpiTile label="A" value="1" sparkline={[1, 3, 2]} />);
    expect(container.querySelector('svg.adm-kpi-spark')).not.toBeNull();
    rerender(<KpiTile label="A" value="1" sparkline={[1]} />);
    expect(container.querySelector('svg.adm-kpi-spark')).toBeNull();
  });
});
