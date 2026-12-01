import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SalesBreakdownRow } from '../../api/sales';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { numberFormatter } from '../../data/formatters';
import { PlatformTabs } from '../../pages/admin/platform/PlatformTabs';
import type { DisplayMoney } from './useDisplayMoney';

export type BreakdownTab = {
  id: string;
  label: string;
  first: string;
  rows: SalesBreakdownRow[];
};

export const BREAKDOWN_PAGE_SIZE = 10;
const integer = numberFormatter();

function BreakdownTable({ tab, display }: { tab: BreakdownTab; display: DisplayMoney }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const shown = tab.rows.slice(page * BREAKDOWN_PAGE_SIZE, (page + 1) * BREAKDOWN_PAGE_SIZE);
  const columns: DataTableColumn<SalesBreakdownRow>[] = [
    {
      key: 'label',
      header: tab.first,
      cell: (row) => (
        <>
          <strong>{row.label}</strong>
          {row.detail ? <span className="platform-secondary">{row.detail}</span> : null}
        </>
      ),
    },
    {
      key: 'sold',
      header: t('operations-reports:salesColSold'),
      align: 'end',
      cell: (row) => integer.format(row.ticketsSold),
    },
    {
      key: 'refunded',
      header: t('operations-reports:salesColRefunded'),
      align: 'end',
      cell: (row) => integer.format(row.ticketsRefunded),
    },
    {
      key: 'net',
      header: t('operations-reports:salesColNet'),
      align: 'end',
      cell: (row) => integer.format(row.netTickets),
    },
    {
      key: 'orders',
      header: t('operations-reports:salesColOrders'),
      align: 'end',
      cell: (row) => integer.format(row.orders),
    },
    {
      key: 'gross',
      header: t('operations-reports:salesColGross'),
      align: 'end',
      cell: (row) => display.format(row.grossSales ?? 0),
    },
    {
      key: 'refunds',
      header: t('operations-reports:salesColRefunds'),
      align: 'end',
      cell: (row) => display.format(row.refunds ?? 0),
    },
    {
      key: 'netSales',
      header: t('operations-reports:salesColNetSales'),
      align: 'end',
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
    <section className="sales-card" aria-label={label}>
      <PlatformTabs
        label={label}
        tabs={tabs.map((tab) => ({ id: tab.id, label: tab.label, count: tab.rows.length }))}
        value={active.id}
        onChange={setSelected}
      >
        <BreakdownTable key={active.id} tab={active} display={display} />
      </PlatformTabs>
    </section>
  );
}
