import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  periodError,
  presetRange,
  reportingToday,
  shiftDate,
} from '../../../features/reporting/salesPeriod';

export type AdminReportFilterValues = {
  from: string;
  to: string;
  /** False while the period is the default last 30 days, so lists of performances need not be narrowed. */
  explicitPeriod: boolean;
  organizationId: string;
  eventId: string;
  error: ReturnType<typeof periodError>;
  /** Exclusive end as a Vietnam-time instant, and the inclusive start, for APIs that take instants. */
  instants: { from: string; to: string };
};

/** The one filter state of Reports for admins, kept in the address so every tab and link shares it. */
export function useAdminReportFilters() {
  const [params, setParams] = useSearchParams();
  const today = useMemo(() => reportingToday(), []);
  const defaults = presetRange('last30', today);
  const explicitPeriod = params.has('from') || params.has('to');
  const from = params.get('from') ?? defaults.from;
  const to = params.get('to') ?? defaults.to;
  const error = periodError(from, to);
  const values: AdminReportFilterValues = {
    from,
    to,
    explicitPeriod,
    organizationId: params.get('organizationId') ?? '',
    eventId: params.get('eventId') ?? '',
    error,
    instants: {
      from: `${from}T00:00:00+07:00`,
      to: `${error === 'invalid' ? to : shiftDate(to, 1)}T00:00:00+07:00`,
    },
  };
  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params);
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      next.delete('page');
      setParams(next, { replace: true });
    },
    [params, setParams],
  );
  return { values, update, today };
}
