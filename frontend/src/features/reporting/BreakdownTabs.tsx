import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SalesBreakdownRow } from '../../api/sales';
import { BreakdownTable } from './SalesReport';
import type { DisplayMoney } from './useDisplayMoney';

export type BreakdownTab = {
  id: string;
  label: string;
  first: string;
  rows: SalesBreakdownRow[];
};

export const BREAKDOWN_PAGE_SIZE = 10;

/** One card for the related breakdowns, so only one table is on screen at a time. */
export function BreakdownTabs({
  label,
  tabs,
  display,
  zone,
}: {
  label: string;
  tabs: BreakdownTab[];
  display: DisplayMoney;
  zone: string;
}) {
  useTranslation();
  const base = useId();
  const [selected, setSelected] = useState(tabs[0]?.id);
  const active = tabs.find((tab) => tab.id === selected) ?? tabs[0];
  if (!active) return null;
  const idOf = (id: string, kind: string) => `${base}-${kind}-${id}`;

  return (
    <section className="sales-card" aria-label={label}>
      <div className="sales-tabs" role="tablist" aria-label={label}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={idOf(tab.id, 'tab')}
            aria-selected={tab.id === active.id}
            aria-controls={idOf(tab.id, 'panel')}
            tabIndex={tab.id === active.id ? 0 : -1}
            onClick={() => setSelected(tab.id)}
            onKeyDown={(event) => {
              let next: BreakdownTab | undefined;
              if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
              else if (event.key === 'ArrowLeft')
                next = tabs[(index + tabs.length - 1) % tabs.length];
              else if (event.key === 'Home') next = tabs[0];
              else if (event.key === 'End') next = tabs[tabs.length - 1];
              if (!next) return;
              event.preventDefault();
              setSelected(next.id);
              document.getElementById(idOf(next.id, 'tab'))?.focus();
            }}
          >
            {tab.label}
            <span className="sales-tab-count">{tab.rows.length}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id={idOf(active.id, 'panel')} aria-labelledby={idOf(active.id, 'tab')}>
        <BreakdownTable
          key={active.id}
          bare
          title={active.label}
          first={active.first}
          rows={active.rows}
          finance
          display={display}
          zone={zone}
          pageSize={BREAKDOWN_PAGE_SIZE}
        />
      </div>
    </section>
  );
}
