import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SalesBreakdownRow } from '../../api/sales';
import { Badge, Card, DataTable, Tabs, type DataTableColumn } from '../../components/ui';
import { formatPercent, integer, startTime } from './salesFormat';
import type { DisplayMoney } from './useDisplayMoney';

export type BreakdownTab = {
  id: string;
  label: string;
  first: string;
  rows: SalesBreakdownRow[];
  /** Show the sell-through column (performance rows). */
  sellThrough?: boolean;
};

export const BREAKDOWN_PAGE_SIZE = 10;

function BreakdownTable({
  tab,
  display,
  finance,
  zone,
}: {
  tab: BreakdownTab;
  display: DisplayMoney;
  finance: boolean;
  zone?: string;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const shown = tab.rows.slice(page * BREAKDOWN_PAGE_SIZE, (page + 1) * BREAKDOWN_PAGE_SIZE);
  const money = (value: number | undefined) => (value === undefined ? '' : display.format(value));
  const columns: DataTableColumn<SalesBreakdownRow>[] = [
    {
      key: 'label',
      header: tab.first,
      cell: (row) => {
        const detail = [
          row.detail,
          row.performanceTitle,
          row.startsAt && zone && startTime(row.startsAt, zone),
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <span className="reports-primary">
            <strong>{row.label}</strong>
            {detail ? <small>{detail}</small> : null}
            {row.provisional ? (
              <span>
                <Badge tone="warning">{t('operations-reports:salesProvisionalRow')}</Badge>
              </span>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'sold',
      header: t('operations-reports:salesColSold'),
      numeric: true,
      cell: (row) => integer.format(row.ticketsSold),
    },
    {
      key: 'refunded',
      header: t('operations-reports:salesColRefunded'),
      numeric: true,
      cell: (row) => integer.format(row.ticketsRefunded),
    },
    {
      key: 'net',
      header: t('operations-reports:salesColNet'),
      numeric: true,
      cell: (row) => integer.format(row.netTickets),
    },
    {
      key: 'orders',
      header: t('operations-reports:salesColOrders'),
      numeric: true,
      cell: (row) => integer.format(row.orders),
    },
    ...(tab.sellThrough
      ? [
          {
            key: 'sellThrough',
            header: t('operations-reports:salesColSellThrough'),
            numeric: true,
            cell: (row: SalesBreakdownRow) =>
              row.sellThrough === undefined ? '' : formatPercent(row.sellThrough),
          },
        ]
      : []),
    ...(finance
      ? [
          {
            key: 'gross',
            header: t('operations-reports:salesColGross'),
            numeric: true,
            cell: (row: SalesBreakdownRow) => money(row.grossSales),
          },
          {
            key: 'refunds',
            header: t('operations-reports:salesColRefunds'),
            numeric: true,
            cell: (row: SalesBreakdownRow) => money(row.refunds),
          },
          {
            key: 'netSales',
            header: t('operations-reports:salesColNetSales'),
            numeric: true,
            cell: (row: SalesBreakdownRow) => money(row.netSales),
          },
        ]
      : []),
  ];
  return (
    <DataTable
      caption={tab.label}
      columns={columns}
      rows={shown}
      rowKey={(row) =>
        `${row.key ?? ''}-${row.performanceId ?? ''}-${row.eventId ?? ''}-${row.label ?? ''}`
      }
      empty={<p>{t('operations-reports:salesEmpty')}</p>}
      pagination={{
        page,
        size: BREAKDOWN_PAGE_SIZE,
        total: tab.rows.length,
        onPageChange: setPage,
      }}
    />
  );
}

const PREFIX = 'sales-breakdown';

/** One card for the related breakdowns, so only one table is on screen at a time. */
export function BreakdownTabs({
  label,
  tabs,
  display,
  finance = true,
  zone,
}: {
  label: string;
  tabs: BreakdownTab[];
  display: DisplayMoney;
  /** False when the caller lacks FINANCE: money columns are left out rather than shown as zero. */
  finance?: boolean;
  /** Time zone for performance start times in row details. */
  zone?: string;
}) {
  const [selected, setSelected] = useState(tabs[0]?.id ?? '');
  const active = tabs.find((tab) => tab.id === selected) ?? tabs[0];
  if (!active) return null;
  return (
    <Card title={label} padding="none" aria-label={label}>
      <div className="reports-card-tabs">
        <Tabs
          label={label}
          idPrefix={PREFIX}
          value={active.id}
          onChange={setSelected}
          tabs={tabs.map((tab) => ({ value: tab.id, label: tab.label, count: tab.rows.length }))}
        />
      </div>
      <div
        role="tabpanel"
        id={`${PREFIX}-${active.id}`}
        aria-labelledby={`${PREFIX}-tab-${active.id}`}
      >
        <BreakdownTable
          key={active.id}
          tab={active}
          display={display}
          finance={finance}
          zone={zone}
        />
      </div>
    </Card>
  );
}
