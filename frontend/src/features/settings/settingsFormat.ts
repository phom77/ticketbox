import { formatLanguage } from '../../i18n';

const units = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
] as const;

/** Whole seconds in an ISO-8601 time duration such as PT3M or PT24H; null when it is not one. */
export function isoDurationSeconds(value: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
    value.trim(),
  );
  if (!match || value.trim() === 'P' || value.trim().endsWith('T')) return null;
  const [, d = '0', h = '0', m = '0', s = '0'] = match;
  return Number(d) * 86_400 + Number(h) * 3_600 + Number(m) * 60 + Math.round(Number(s));
}

/** "3 minutes", "1 hour 30 minutes": at most two units, localized. */
export function humanDuration(totalSeconds: number): string {
  const locale = formatLanguage();
  if (totalSeconds <= 0) {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'second',
      unitDisplay: 'long',
    }).format(0);
  }
  let rest = totalSeconds;
  const parts: string[] = [];
  for (const [unit, size] of units) {
    const amount = Math.floor(rest / size);
    if (amount < 1) continue;
    rest -= amount * size;
    parts.push(
      new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(amount),
    );
    if (parts.length === 2) break;
  }
  return parts.join(' ');
}

/** Durations arrive as ISO text (PT3M) or as milliseconds (10000). */
export function formatDuration(value: string, unit: 'iso' | 'ms'): string | null {
  if (unit === 'ms') {
    const ms = Number(value);
    if (!Number.isFinite(ms) || ms < 0) return null;
    return ms < 1000
      ? new Intl.NumberFormat(formatLanguage(), {
          style: 'unit',
          unit: 'millisecond',
          unitDisplay: 'long',
        }).format(ms)
      : humanDuration(Math.round(ms / 1000));
  }
  const seconds = isoDurationSeconds(value);
  return seconds === null ? null : humanDuration(seconds);
}

/** "10MB" becomes "10 MB"; anything else is null. */
export function formatBytes(value: string): string | null {
  const match = /^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/i.exec(value.trim());
  return match ? `${match[1]} ${match[2].toUpperCase()}` : null;
}

export type Truth = 'yes' | 'no' | 'unknown';

/** yes/no, true/false and configured/not configured. */
export function truth(value: string): Truth {
  const text = value.trim().toLowerCase();
  if (['yes', 'true', 'configured', 'enabled'].includes(text)) return 'yes';
  if (['no', 'false', 'not configured', 'disabled'].includes(text)) return 'no';
  return 'unknown';
}

export function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Only absolute http(s) addresses become links, so a build variable can never inject a script URL. */
export function safeHttpUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
