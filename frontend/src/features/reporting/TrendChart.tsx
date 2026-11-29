import {
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import './TrendChart.css';
import { numberFormatter } from '../../data/formatters';
import { money as vnd } from './salesFormat';
import { niceTicks } from './trendScale';

export type TrendPoint = {
  key: string;
  /** Short axis label. */
  axis: string;
  /** Full label announced for the point. */
  label: string;
  tickets: number;
  /** Absent without the finance grant. Always stored VND. */
  revenue?: number;
};

/** How revenue is shown: stored VND amounts are converted for the chart and formatted in the display currency. */
export type TrendMoney = {
  convert: (vnd: number) => number;
  format: (converted: number) => string;
  /** Currency code shown as a hint on the axis and series label. */
  unit?: string;
  /** Converted amounts are estimates, so readouts carry a leading "≈". */
  approximate?: boolean;
};

type Series = 'tickets' | 'revenue';

const integer = numberFormatter();
const compact = numberFormatter({ notation: 'compact', maximumFractionDigits: 1 });
const vndMoney: TrendMoney = {
  convert: (amount) => amount,
  format: (amount) => vnd.format(amount),
};

const height = 260;
const padding = { top: 16, right: 16, bottom: 32, left: 56 };
const chartHeight = height - padding.top - padding.bottom;
const maxMarkers = 45;
const labelSpace = 72;

/**
 * Line chart of tickets or revenue over time. It fills its container, thins the time axis to what fits, and has a
 * single keyboard stop that moves the active point with the arrow keys. The revenue series is offered only when
 * the data carries revenue. `actions` render beside the series switch, in the chart header.
 */
export function TrendChart({
  points,
  title,
  actions,
  money = vndMoney,
}: {
  points: TrendPoint[];
  title?: ReactNode;
  actions?: ReactNode;
  money?: TrendMoney;
}) {
  const { t } = useTranslation();
  const id = useId();
  const hasRevenue = points.length > 0 && points.every((point) => point.revenue !== undefined);
  const [series, setSeries] = useState<Series>('tickets');
  const [activeIndex, setActiveIndex] = useState(Math.max(0, points.length - 1));
  const [pointer, setPointer] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  // A callback ref so the observer attaches when the frame first appears, for example after an empty state.
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => setActiveIndex(Math.max(0, points.length - 1)), [points]);
  useLayoutEffect(() => {
    const element = frame;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth > 0) setWidth(Math.max(280, Math.round(element.clientWidth)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [frame]);

  const mode: Series = hasRevenue ? series : 'tickets';
  const value = (point: TrendPoint) =>
    mode === 'revenue' ? money.convert(point.revenue ?? 0) : point.tickets;
  const format = (amount: number) =>
    mode === 'revenue'
      ? `${money.approximate ? '≈ ' : ''}${money.format(amount)}`
      : integer.format(amount);
  const unit = mode === 'revenue' ? money.unit : undefined;
  const empty = points.every((point) => point.tickets === 0 && (point.revenue ?? 0) === 0);

  const header = (
    <div className="trend-header">
      {title}
      <div className="trend-tools">
        {hasRevenue && !empty && (
          <div
            className="trend-switch"
            role="group"
            aria-label={t('operations-reports:salesSeries')}
          >
            {(['tickets', 'revenue'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => setSeries(option)}
              >
                {t(`operations-reports:salesSeries_${option}`)}
                {option === 'revenue' && money.unit ? ` (${money.unit})` : ''}
              </button>
            ))}
          </div>
        )}
        {actions}
      </div>
    </div>
  );

  if (!points.length || empty)
    return (
      <div className="trend-panel">
        {header}
        <div className="trend-empty">
          <p>{t('operations-reports:salesEmpty')}</p>
        </div>
      </div>
    );

  // Scale over round ticks that include zero, so negative buckets (refunds above sales) stay inside the plot.
  const values = points.map(value);
  const ticks = niceTicks(Math.min(0, ...values), Math.max(1, ...values), mode === 'tickets');
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const span = max - min || 1;
  const innerWidth = width - padding.left - padding.right;
  const yOf = (amount: number) => padding.top + chartHeight - ((amount - min) / span) * chartHeight;
  const xOf = (index: number) =>
    padding.left +
    (points.length === 1 ? innerWidth / 2 : (index * innerWidth) / (points.length - 1));
  const placed = points.map((point, index) => ({ point, x: xOf(index), y: yOf(value(point)) }));
  const line = placed
    .map((item, index) => `${index ? 'L' : 'M'} ${item.x.toFixed(1)} ${item.y.toFixed(1)}`)
    .join(' ');
  const baseline = yOf(Math.max(min, 0));
  const area = `${line} L ${placed[placed.length - 1].x.toFixed(1)} ${baseline} L ${placed[0].x.toFixed(1)} ${baseline} Z`;
  const active = placed[Math.min(activeIndex, placed.length - 1)];
  const step = Math.max(
    1,
    Math.ceil(points.length / Math.max(2, Math.floor(innerWidth / labelSpace))),
  );
  const labelled = placed.map((_, index) => index).filter((index) => index % step === 0);

  function nearest(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / (box.width || width)) * width;
    const index = Math.round(((x - padding.left) / innerWidth) * (points.length - 1));
    setKeyboard(false);
    setActiveIndex(Math.min(points.length - 1, Math.max(0, index || 0)));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = points.length - 1;
    const next =
      event.key === 'ArrowLeft'
        ? activeIndex - 1
        : event.key === 'ArrowRight'
          ? activeIndex + 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setKeyboard(true);
    setActiveIndex(Math.min(last, Math.max(0, next)));
  }

  // The SVG scales with its frame, so the tooltip is placed in percentages of the same viewBox.
  const tooltipLeft = Math.min(Math.max(active.x, 84), width - 84);

  return (
    <div className="trend-panel">
      {header}
      <p className="trend-readout" aria-live={keyboard ? 'polite' : 'off'}>
        <span>
          {pointer || keyboard
            ? active.point.label
            : t('admin-platform:trend_latest', { label: active.point.label })}
        </span>
        <strong>{format(value(active.point))}</strong>
      </p>
      <div
        ref={setFrame}
        className="trend-frame"
        role="group"
        tabIndex={0}
        aria-label={t(`operations-reports:salesChartDescription_${mode}`)}
        onKeyDown={onKeyDown}
        onFocus={() => setPointer(true)}
        onBlur={() => {
          setPointer(false);
          setKeyboard(false);
        }}
      >
        <svg
          className="trend-chart"
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          role="img"
          aria-labelledby={`${id}-title`}
          onPointerMove={nearest}
          onPointerEnter={() => setPointer(true)}
          onPointerLeave={(event) => {
            // After a touch tap the pointer "leaves" at once; keep the tooltip until focus moves away.
            if (event.pointerType !== 'touch') setPointer(false);
          }}
        >
          <title id={`${id}-title`}>{t('operations-reports:salesChartTitle')}</title>
          {unit && (
            <text
              x={padding.left - 8}
              y={padding.top - 4}
              textAnchor="end"
              className="trend-axis trend-unit"
            >
              {unit}
            </text>
          )}
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={yOf(tick)}
                y2={yOf(tick)}
                className="trend-grid"
              />
              <text x={padding.left - 8} y={yOf(tick) + 4} textAnchor="end" className="trend-axis">
                {compact.format(tick)}
              </text>
            </g>
          ))}
          {min < 0 && (
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={yOf(0)}
              y2={yOf(0)}
              className="trend-zero"
              data-testid="zero-line"
            />
          )}
          <path d={area} className="trend-area" />
          <path d={line} className="trend-line" />
          {pointer && (
            <line
              x1={active.x}
              x2={active.x}
              y1={padding.top}
              y2={padding.top + chartHeight}
              className="trend-cursor"
            />
          )}
          {(points.length <= maxMarkers ? placed : [active]).map((item) => (
            <circle
              key={item.point.key}
              cx={item.x}
              cy={item.y}
              r={item === active ? 5 : 3}
              className={item === active ? 'trend-point is-active' : 'trend-point'}
              aria-hidden
            />
          ))}
          {labelled.map((index) => (
            <text
              key={placed[index].point.key}
              x={placed[index].x}
              y={height - 10}
              textAnchor="middle"
              className="trend-axis"
            >
              {placed[index].point.axis}
            </text>
          ))}
        </svg>
        {pointer && (
          <div
            className="trend-tooltip"
            role="presentation"
            style={{
              left: `${(tooltipLeft / width) * 100}%`,
              top: `${(Math.max(0, active.y - 58) / height) * 100}%`,
            }}
          >
            <span>{active.point.label}</span>
            <strong>{format(value(active.point))}</strong>
          </div>
        )}
      </div>
    </div>
  );
}
