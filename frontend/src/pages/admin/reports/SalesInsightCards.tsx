import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SalesBreakdownRow } from '../../../api/sales';
import { Card, SegmentedControl } from '../../../components/ui';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { vndDisplay as vnd } from '../../../features/reporting/useDisplayMoney';
import { RankedBars, type RankedItem } from './RankedBars';

const TOP = 6;

function ranked(
  rows: SalesBreakdownRow[],
  total: number,
  t: (key: string, options?: Record<string, unknown>) => string,
  withAmount: boolean,
): RankedItem[] {
  return rows.map((row, index) => {
    const share = total > 0 ? (row.netTickets / total) * 100 : 0;
    return {
      key: `${row.key ?? row.eventId ?? ''}-${row.label ?? ''}-${index}`,
      label: row.label ?? '',
      value: row.netTickets,
      display: integer.format(row.netTickets),
      secondary: withAmount ? vnd.format(row.netSales ?? 0) : formatPercent(share),
      valueText: t('operations-reports:salesRankValue', {
        tickets: integer.format(row.netTickets),
        share: formatPercent(share),
      }),
    };
  });
}

function byTickets(rows: SalesBreakdownRow[]) {
  return rows.filter((row) => row.netTickets > 0).sort((a, b) => b.netTickets - a.netTickets);
}

/** The events that sold the most tickets, each with its net sales beside the count. */
export function TopEventsCard({ events }: { events: SalesBreakdownRow[] }) {
  const { t } = useTranslation();
  const sorted = byTickets([...events]);
  const total = sorted.reduce((sum, row) => sum + row.netTickets, 0);
  return (
    <Card title={t('operations-reports:salesTopEvents')}>
      {sorted.length === 0 ? (
        <p className="admin-reports-note">{t('operations-reports:salesTopEventsEmpty')}</p>
      ) : (
        <RankedBars
          label={t('operations-reports:salesTopEvents')}
          items={ranked(sorted.slice(0, TOP), total, t, true)}
        />
      )}
    </Card>
  );
}

/** Who the tickets came through: payment providers, or organizations when no organization is chosen. */
export function TicketShareCard({
  providers,
  organizations,
}: {
  providers: SalesBreakdownRow[];
  /** Left empty while one organization is chosen, so only the provider split is offered. */
  organizations?: SalesBreakdownRow[];
}) {
  const { t } = useTranslation();
  const [by, setBy] = useState<'provider' | 'organization'>('provider');
  const split = organizations && by === 'organization' ? 'organization' : 'provider';
  const sorted = byTickets([...(split === 'organization' ? organizations! : providers)]);
  const total = sorted.reduce((sum, row) => sum + row.netTickets, 0);
  const rest = sorted.slice(TOP);
  const rows: SalesBreakdownRow[] = [
    ...sorted.slice(0, TOP),
    ...(rest.length > 0
      ? [
          {
            ...rest[0],
            key: 'other',
            eventId: undefined,
            label: t('operations-reports:salesShareOther'),
            netTickets: rest.reduce((sum, row) => sum + row.netTickets, 0),
          },
        ]
      : []),
  ];
  return (
    <Card
      title={t('operations-reports:salesShareTitle')}
      action={
        organizations ? (
          <SegmentedControl
            label={t('operations-reports:salesShareBy')}
            value={split}
            onChange={setBy}
            options={[
              { value: 'provider', label: t('operations-reports:salesColProvider') },
              { value: 'organization', label: t('operations-reports:salesColOrganization') },
            ]}
          />
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="admin-reports-note">{t('operations-reports:salesTopEventsEmpty')}</p>
      ) : (
        <RankedBars
          label={t('operations-reports:salesShareTitle')}
          items={ranked(rows, total, t, false)}
        />
      )}
    </Card>
  );
}
