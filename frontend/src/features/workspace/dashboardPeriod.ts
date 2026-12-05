export const dashboardPeriods = ['today', 'last7', 'last30'] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];
