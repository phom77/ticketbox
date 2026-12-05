/** The sales report, optionally narrowed to an event or a performance. */
export const salesLink = (extra: Record<string, string> = {}) =>
  '/organizer/reports?' + new URLSearchParams({ view: 'sales', ...extra });
