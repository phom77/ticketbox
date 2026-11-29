export type SearchKind = 'reference' | 'email' | 'phone';

/** One search box: an at-sign means an email, mostly digits a phone number, anything else an order reference. */
export function classifySearch(text: string): SearchKind {
  if (text.includes('@')) return 'email';
  if (/^\+?[\d\s().-]{6,}$/.test(text)) return 'phone';
  return 'reference';
}
