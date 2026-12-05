import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SalesBreakdownRow } from '../../../api/sales';
import { Card, DataTable, Tabs, type DataTableColumn } from '../../../components/ui';
import { integer } from '../../../features/reporting/salesFormat';
import type { DisplayMoney } from '../../../features/reporting/useDisplayMoney';

export type BreakdownTab = {
  id: string;
  label: string;
  first: string;
  rows: SalesBreakdownRow[];
};

export const BREAKDOWN_PAGE_SIZE = 10;

function BreakdownTable({ tab, display }: { tab: BreakdownTab; display: DisplayMoney }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const shown = tab.rows.slice(page * BREAKDOWN_PAGE_SIZE, (page + 1) * BREAKDOWN_PAGE_SIZE);
  const columns: DataTableColumn<SalesBreakdownRow>[] = [
    {
      key: 'label',
      header: tab.first,
      cell: (row) => (
        <span className="admin-reports-primary">
          <strong>{row.label}</strong>
          {row.detail ? <small>{row.detail}</small> : null}
        </span>
      ),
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
    {
      key: 'gross',
      header: t('operations-reports:salesColGross'),
      numeric: true,
      cell: (row) => display.format(row.grossSales ?? 0),
    },
    {
      key: 'refunds',
      header: t('operations-reports:salesColRefunds'),
      numeric: true,
      cell: (row) => display.format(row.refunds ?? 0),
    },
    {
      key: 'netSales',
      header: t('operations-reports:salesColNetSales'),
      numeric: true,
      cell: (row) => display.format(row.netSales ?? 0),
    },
  ];
  return (
    <DataTable
      caption={tab.label}
      columns={columns}
      rows={shown}
      rowKey={(row) => `${row.key ?? ''}-${row.eventId ?? ''}-${row.label ?? ''}`}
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

const PREFIX = 'admin-sales-breakdown';

/** One card for the related breakdowns, so only one table is on screen at a time. */
export function BreakdownTabs({
  label,
  tabs,
  display,
}: {
  label: string;
  tabs: BreakdownTab[];
  display: DisplayMoney;
  zone?: string;
}) {
  const [selected, setSelected] = useState(tabs[0]?.id ?? '');
  const active = tabs.find((tab) => tab.id === selected) ?? tabs[0];
  if (!active) return null;
  return (
    <Card title={label} padding="none" aria-label={label}>
      <div className="admin-reports-card-tabs">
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
        <BreakdownTable key={active.id} tab={active} display={display} />
      </div>
    </Card>
  );
}
