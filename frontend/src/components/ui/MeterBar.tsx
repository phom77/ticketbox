import type { BadgeTone } from './statusTones';

type MeterTone = BadgeTone | 'chart';

/**
 * A progress bar for a share of a whole (sold of capacity). `label` is the accessible name and
 * `valueText` the spoken value, for example "86% sold".
 */
export function MeterBar({
  value,
  max,
  label,
  valueText,
  tone = 'chart',
}: {
  value: number;
  max: number;
  label: string;
  valueText?: string;
  tone?: MeterTone;
}) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      className="tb-meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
    >
      <span className="tb-meter-fill" data-tone={tone} style={{ width: `${share * 100}%` }} />
    </div>
  );
}

export type MeterSegment = { key: string; value: number; tone: MeterTone; label: string };

/** Parts of one whole side by side (payment outcomes per provider). The summary is the accessible text. */
export function StackedBar({ segments, summary }: { segments: MeterSegment[]; summary: string }) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0) || 1;
  return (
    <div className="tb-meter tb-meter-stacked" role="img" aria-label={summary}>
      {segments.map((segment) => (
        <span
          key={segment.key}
          className="tb-meter-fill"
          data-tone={segment.tone}
          title={segment.label}
          style={{ width: `${(Math.max(0, segment.value) / total) * 100}%` }}
        />
      ))}
    </div>
  );
}
