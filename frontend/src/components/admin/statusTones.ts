export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const lifecycleStatuses = [
  'DRAFT',
  'IN_REVIEW',
  'SCHEDULED',
  'LIVE',
  'ENDED',
  'CANCELLED',
] as const;
export type LifecycleStatus = (typeof lifecycleStatuses)[number];

export const salesStatuses = ['NOT_ON_SALE', 'ON_SALE', 'SOLD_OUT', 'SALES_CLOSED'] as const;
export type SalesStatus = (typeof salesStatuses)[number];

/** The one tone map for every status badge, so the same word has the same colour on every screen. */
export const statusTones: Record<LifecycleStatus | SalesStatus, BadgeTone> = {
  DRAFT: 'neutral',
  IN_REVIEW: 'warning',
  SCHEDULED: 'info',
  LIVE: 'success',
  ENDED: 'neutral',
  CANCELLED: 'danger',
  NOT_ON_SALE: 'neutral',
  ON_SALE: 'success',
  SOLD_OUT: 'warning',
  SALES_CLOSED: 'neutral',
};
