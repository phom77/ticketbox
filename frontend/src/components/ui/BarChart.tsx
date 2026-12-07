import { useEffect, useId, useRef, useState } from 'react';
import { compactNumber } from '../../data/formatters';

export type ChartTone =
  | 'chart-1'
  | 'chart-2'
  | 'chart-3'
  | 'chart-4'
  | 'chart-5'
  | 'chart-6'
  | 'primary'
  | 'olive'
  | 'olive-soft'
  | 'coral'
  | 'coral-soft'
  | 'amber';

export type BarSeries = {
  key: string;
  label: string;
  /** Defaults to the next of the six chart colours (--tb-chart-1..6) by position. */
  tone?: ChartTone;
  values: number[];
  /** Draw as bars (default) or as a line with points, to combine volume and rate in one chart. */
  type?: 'bar' | 'line';
  /** 'secondary' plots against a second y-axis on the right, for a measure on another scale (money against tickets). */
  axis?: 'primary' | 'secondary';
  /** Exact format for this series in the tooltip and table; defaults to the chart's formatValue. */
  format?: (value: number) => string;
};

const FONT = 14;
const GAP_BETWEEN_BARS = 3;

/** Ticks for a second axis that line up with the first axis's gridlines (same number of intervals). */
function alignedScale(max: number, integers: boolean, intervals: number) {
  const step = niceScale(max, integers, intervals)[1];
  return Array.from({ length: intervals + 1 }, (_, index) => index * step);
}

/** A tick step that lands on round numbers (1, 2, 2.5, 5 x 10^n). */
function niceScale(max: number, integers: boolean, intervals = 4) {
  const safeMax = max > 0 ? max : 1;
  const step = niceStep(safeMax / intervals, integers);
  const count = Math.max(1, Math.ceil(safeMax / step - 1e-9));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

/** A round step (1, 2, 2.5, 5 x 10^n) at least as large as raw. */
function niceStep(raw: number, integers: boolean) {
  const safe = raw > 0 ? raw : 1;
  const magnitude = 10 ** Math.floor(Math.log10(safe));
  const normal = safe / magnitude;
  const step =
    (normal <= 1 ? 1 : normal <= 2 ? 2 : normal <= 2.5 ? 2.5 : normal <= 5 ? 5 : 10) * magnitude;
  return integers && step < 1 ? 1 : step;
}

type Extent = { min: number; max: number; integers: boolean };

/**
 * Ticks for values below zero: both axes get the same number of intervals with zero on the same gridline,
 * choosing the split that wastes the least height.
 */
function signedScales(primary: Extent, secondary: Extent | null, intervals = 4) {
  let best = { below: 1, primaryStep: 1, secondaryStep: 1, waste: Infinity };
  for (let below = 1; below < intervals; below += 1) {
    const above = intervals - below;
    const stepFor = (extent: Extent) =>
      niceStep(Math.max(-extent.min / below, extent.max / above), extent.integers);
    const wasteOf = (extent: Extent, step: number) =>
      (step * intervals) / (extent.max - extent.min || 1);
    const primaryStep = stepFor(primary);
    const secondaryStep = secondary ? stepFor(secondary) : 1;
    const waste =
      wasteOf(primary, primaryStep) + (secondary ? wasteOf(secondary, secondaryStep) : 0);
    if (waste < best.waste) best = { below, primaryStep, secondaryStep, waste };
  }
  const ticks = (step: number) =>
    Array.from({ length: intervals + 1 }, (_, index) => (index - best.below) * step);
  return {
    primary: ticks(best.primaryStep),
    secondary: secondary ? ticks(best.secondaryStep) : [],
  };
}

const textWidth = (text: string) => text.length * (FONT * 0.58) + 2;

/**
 * Vertical bars and lines over categories (days, weeks). Every value is readable: a y-axis with formatted
 * ticks and gridlines, x-axis labels, value labels where they fit, and a tooltip with the exact figures on
 * hover and on keyboard focus. Series colours come from the chart tokens; several series get a legend.
 * A visually hidden table holds the same numbers for screen readers.
 *
 * formatValue gives exact values (tooltip, table); formatAxis gives short ones (ticks, bar labels).
 */
export function BarChart({
  label,
  categories,
  axisLabels,
  series,
  formatValue = (value) => String(value),
  formatAxis,
  formatSecondaryAxis,
  height = 220,
  legend = true,
}: {
  label: string;
  categories: string[];
  /** Short labels under the bars, one per category (defaults to the categories). */
  axisLabels?: string[];
  series: BarSeries[];
  formatValue?: (value: number) => string;
  /** Compact format for the y-axis and on-chart labels. Defaults to compact numbers ("4.6K"). */
  formatAxis?: (value: number) => string;
  /** Compact format for the right-hand axis of series with axis="secondary". Defaults to formatAxis. */
  formatSecondaryAxis?: (value: number) => string;
  height?: number;
  /** Set false when the page prints its own legend (for example in the card header). */
  legend?: boolean;
}) {
  const titleId = useId();
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  // One tab stop for the whole plot; the arrow keys move between categories.
  const [roving, setRoving] = useState(0);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      const next = Math.round(element.clientWidth);
      if (next > 0) setWidth(next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const short = formatAxis ?? ((value: number) => compactNumber.format(value));
  const isSecondary = (entry: BarSeries) => entry.axis === 'secondary';
  const primaryValues = series.filter((entry) => !isSecondary(entry)).flatMap((e) => e.values);
  const secondaryValues = series.filter(isSecondary).flatMap((entry) => entry.values);
  const integers = primaryValues.every((value) => Number.isInteger(value));
  const secondaryIntegers = secondaryValues.every((value) => Number.isInteger(value));
  const signed = [...primaryValues, ...secondaryValues].some((value) => value < 0);
  let ticks: number[];
  let secondaryTicks: number[];
  if (signed) {
    // A negative value (net tickets after refunds) needs room below zero on both axes.
    const scales = signedScales(
      { min: Math.min(0, ...primaryValues), max: Math.max(0, ...primaryValues), integers },
      secondaryValues.length
        ? {
            min: Math.min(0, ...secondaryValues),
            max: Math.max(0, ...secondaryValues),
            integers: secondaryIntegers,
          }
        : null,
    );
    ticks = scales.primary;
    secondaryTicks = scales.secondary;
  } else {
    ticks = niceScale(Math.max(0, ...primaryValues), integers);
    secondaryTicks = secondaryValues.length
      ? alignedScale(Math.max(0, ...secondaryValues), secondaryIntegers, ticks.length - 1)
      : [];
  }
  const top = ticks[ticks.length - 1];
  const bottom = ticks[0];
  const shortSecondary = formatSecondaryAxis ?? short;
  const secondaryTop = secondaryTicks[secondaryTicks.length - 1] || 1;
  const secondaryBottom = secondaryTicks[0] ?? 0;
  const left = Math.ceil(Math.max(...ticks.map((tick) => textWidth(short(tick))))) + 14;
  const right = secondaryTicks.length
    ? Math.ceil(Math.max(...secondaryTicks.map((tick) => textWidth(shortSecondary(tick))))) + 14
    : 8;
  const topPad = FONT + 10;
  const bottomPad = FONT + 14;
  const plotWidth = Math.max(80, width - left - right);
  const plotHeight = Math.max(80, height - topPad - bottomPad);
  const baseline = topPad + plotHeight;
  const yFor = (value: number, entry?: BarSeries) => {
    const [high, low] =
      entry && isSecondary(entry) ? [secondaryTop, secondaryBottom] : [top, bottom];
    return topPad + ((high - value) / (high - low || 1)) * plotHeight;
  };
  const zero = yFor(0);
  const formatOf = (entry: BarSeries) => entry.format ?? formatValue;
  const groupWidth = plotWidth / Math.max(1, categories.length);
  const barSeries = series.filter((entry) => entry.type !== 'line');
  const barCount = Math.max(1, barSeries.length);
  const gaps = GAP_BETWEEN_BARS * (barCount - 1);
  // Bars use most of their band; a dense chart keeps a readable minimum while never spilling into the next band.
  const roomy = (groupWidth * 0.8 - gaps) / barCount;
  const tight = (groupWidth - 2 - gaps) / barCount;
  const barWidth = Math.max(2, Math.min(40, Math.max(5, roomy), tight));
  // Value labels print only when every one fits its bar slot, so a chart never labels some bars and not others.
  const labelRoom = barSeries.length === 1 ? groupWidth - 6 : barWidth + GAP_BETWEEN_BARS;
  // Labels would run into a line series on a dense chart; the tooltip keeps the exact values.
  const hasLine = series.some((entry) => entry.type === 'line');
  const labelsFit =
    barSeries.length > 0 &&
    !(hasLine && categories.length > 12) &&
    Math.max(
      ...barSeries.flatMap((entry) => entry.values.map((value) => textWidth(short(value)))),
    ) <= labelRoom;
  const clusterWidth = barWidth * barSeries.length + GAP_BETWEEN_BARS * (barSeries.length - 1);
  // Print every nth x label so they never collide.
  const widest = Math.max(
    ...categories.map((category, index) => textWidth(axisLabels?.[index] ?? category)),
  );
  const labelStep = Math.max(1, Math.ceil((widest + 12) / groupWidth));
  const toneOf = (entry: BarSeries) =>
    entry.tone ?? (`chart-${(series.indexOf(entry) % 6) + 1}` as ChartTone);
  const centerOf = (index: number) => left + index * groupWidth + groupWidth / 2;
  const tipSide = active !== null && centerOf(active) > width * 0.6 ? 'end' : 'start';

  return (
    <figure className="tb-chart" aria-labelledby={titleId}>
      <figcaption id={titleId} className="sr-only">
        {label}
      </figcaption>
      {legend && series.length > 1 ? (
        <ul className="tb-chart-legend">
          {series.map((entry) => (
            <li key={entry.key}>
              <span
                className="tb-chart-swatch"
                data-tone={toneOf(entry)}
                data-shape={entry.type === 'line' ? 'line' : 'bar'}
              />
              {entry.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="tb-chart-plot" ref={host}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          role="group"
          aria-label={label}
          focusable="false"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className={tick === 0 ? 'tb-chart-axis' : 'tb-chart-grid'}
                x1={left}
                x2={left + plotWidth}
                y1={yFor(tick)}
                y2={yFor(tick)}
              />
              <text className="tb-chart-tick" x={left - 8} y={yFor(tick)} dy="0.34em">
                {short(tick)}
              </text>
            </g>
          ))}
          {secondaryTicks.map((tick, index) => (
            <text
              key={tick}
              className="tb-chart-tick"
              data-side="end"
              x={left + plotWidth + 8}
              y={yFor(ticks[index])}
              dy="0.34em"
            >
              {shortSecondary(tick)}
            </text>
          ))}
          {active !== null ? (
            <rect
              className="tb-chart-highlight"
              x={left + active * groupWidth}
              y={topPad}
              width={groupWidth}
              height={plotHeight}
            />
          ) : null}
          {categories.map((category, index) => {
            const start = centerOf(index) - clusterWidth / 2;
            return (
              <g key={index}>
                {barSeries.map((entry, barIndex) => {
                  const value = entry.values[index] ?? 0;
                  const barHeight = Math.max(
                    value !== 0 ? 2 : 0,
                    (Math.abs(value) / (top - bottom || 1)) * plotHeight,
                  );
                  const y = value >= 0 ? zero - barHeight : zero;
                  const x = start + barIndex * (barWidth + GAP_BETWEEN_BARS);
                  const text = short(value);
                  return (
                    <g key={entry.key}>
                      <rect
                        className="tb-chart-bar"
                        data-tone={toneOf(entry)}
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={Math.min(5, barWidth / 2)}
                      />
                      {labelsFit && value !== 0 ? (
                        <text
                          className="tb-chart-value"
                          x={x + barWidth / 2}
                          y={value > 0 ? y - 6 : y + barHeight + FONT}
                        >
                          {text}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
                {index % labelStep === 0 ? (
                  <text className="tb-chart-xlabel" x={centerOf(index)} y={baseline + FONT + 6}>
                    {axisLabels?.[index] ?? category}
                  </text>
                ) : null}
              </g>
            );
          })}
          {series
            .filter((entry) => entry.type === 'line')
            .map((entry) => {
              const points = categories.map(
                (_, index) => [centerOf(index), yFor(entry.values[index] ?? 0, entry)] as const,
              );
              return (
                <g key={entry.key} className="tb-chart-line" data-tone={toneOf(entry)}>
                  <polyline points={points.map(([x, y]) => `${x},${y}`).join(' ')} />
                  {points.map(([x, y], index) => (
                    <circle key={index} cx={x} cy={y} r={active === index ? 5 : 3.5} />
                  ))}
                </g>
              );
            })}
          {categories.map((category, index) => (
            <rect
              key={index}
              className="tb-chart-hit"
              x={left + index * groupWidth}
              y={topPad}
              width={groupWidth}
              height={plotHeight + bottomPad}
              tabIndex={index === roving ? 0 : -1}
              role="img"
              aria-label={[
                category,
                ...series.map(
                  (entry) => `${entry.label}: ${formatOf(entry)(entry.values[index] ?? 0)}`,
                ),
              ].join(', ')}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive((current) => (current === index ? null : current))}
              onFocus={() => {
                setActive(index);
                setRoving(index);
              }}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const hits =
                  event.currentTarget.parentElement?.querySelectorAll<SVGRectElement>(
                    '.tb-chart-hit',
                  );
                hits?.[Math.min(categories.length - 1, Math.max(0, index + step))]?.focus();
              }}
              onBlur={() => setActive((current) => (current === index ? null : current))}
            />
          ))}
        </svg>
        {active !== null ? (
          <div
            className="tb-chart-tooltip"
            data-side={tipSide}
            style={{ left: centerOf(active), top: topPad }}
            aria-hidden="true"
          >
            <strong>{categories[active]}</strong>
            {series.map((entry) => (
              <span key={entry.key}>
                <i className="tb-chart-swatch" data-tone={toneOf(entry)} />
                {entry.label}
                <b>{formatOf(entry)(entry.values[active] ?? 0)}</b>
              </span>
            ))}
          </div>
        ) : null}
      </div>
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
                <td key={entry.key}>{formatOf(entry)(entry.values[index] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Lines over categories: the same chart with every series drawn as a line. */
export function LineChart({ series, ...rest }: Parameters<typeof BarChart>[0]) {
  return (
    <BarChart {...rest} series={series.map((entry) => ({ ...entry, type: 'line' as const }))} />
  );
}
