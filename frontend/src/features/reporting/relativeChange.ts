/** Change against the previous period; null when there is nothing meaningful to compare with. */
export function relativeChange(current: number | undefined, previous: number | undefined) {
  if (current === undefined || previous === undefined) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / previous;
}
