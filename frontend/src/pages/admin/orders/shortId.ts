/** A long id shortened for reading; the full value belongs in a title or a copy button. */
export function shortId(value: string) {
  return value.length > 13 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
}
