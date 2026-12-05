import { useId } from 'react';

export type ChartTone = 'primary' | 'olive' | 'olive-soft' | 'coral' | 'coral-soft' | 'amber';

export type BarSeries = { key: string; label: string; tone: ChartTone; values: number[] };

/**
 * Grouped vertical bars over categories (weeks, days), with a legend and a visually hidden table
 * holding the same numbers for screen readers. Colours come only from the chart tokens.
 */
export function BarChart({
  label,
  categories,
  axisLabels,
  series,
  formatValue = (value) => String(value),
  height = 200,
}: {
  label: string;
  categories: string[];
  /** Short labels under the bars, one per category (defaults to the categories). */
  axisLabels?: string[];
  series: BarSeries[];
  formatValue?: (value: number) => string;
  height?: number;
}) {
  const titleId = useId();
  const max = Math.max(1, ...series.flatMap((entry) => entry.values));
  const width = 600;
  const plotHeight = height - 24;
  const groupWidth = width / Math.max(1, categories.length);
  // Long ranges (a month of days) print every nth label so they stay readable.
  const labelStep = Math.max(1, Math.ceil(categories.length / 8));
  const barWidth = Math.min(28, (groupWidth * 0.6) / Math.max(1, series.length));
  return (
    <figure className="tb-chart" aria-labelledby={titleId}>
      <figcaption id={titleId} className="sr-only">
        {label}
      </figcaption>
      {series.length > 1 ? (
        <ul className="tb-chart-legend" aria-hidden="true">
          {series.map((entry) => (
            <li key={entry.key}>
              <span className="tb-chart-swatch" data-tone={entry.tone} />
              {entry.label}
            </li>
          ))}
        </ul>
      ) : null}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="presentation"
        aria-hidden="true"
        focusable="false"
      >
        {[0.5, 1].map((step) => (
          <line
            key={step}
            className="tb-chart-grid"
            x1="0"
            x2={width}
            y1={plotHeight - plotHeight * step}
            y2={plotHeight - plotHeight * step}
          />
        ))}
        <line className="tb-chart-axis" x1="0" x2={width} y1={plotHeight} y2={plotHeight} />
        {categories.map((category, index) => {
          const start =
            index * groupWidth +
            (groupWidth - barWidth * series.length - 6 * (series.length - 1)) / 2;
          return (
            <g key={index}>
              {series.map((entry, seriesIndex) => {
                const value = entry.values[index] ?? 0;
                const barHeight = (value / max) * (plotHeight - 8);
                return (
                  <rect
                    key={entry.key}
                    className="tb-chart-bar"
                    data-tone={entry.tone}
                    x={start + seriesIndex * (barWidth + 6)}
                    y={plotHeight - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={Math.min(6, barWidth / 2)}
                  />
                );
              })}
              {index % labelStep === 0 ? (
                <text
                  className="tb-chart-label"
                  x={index * groupWidth + groupWidth / 2}
                  y={height - 4}
                >
                  {axisLabels?.[index] ?? category}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <thead>
          <tr>
            <th scope="col">{label}</th>
            {series.map((entry) => (
              <th key={entry.key} scope="col">
                {entry.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((category, index) => (
            <tr key={index}>
              <th scope="row">{category}</th>
              {series.map((entry) => (
                <td key={entry.key}>{formatValue(entry.values[index] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
