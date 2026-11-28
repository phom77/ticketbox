import { useTranslation } from 'react-i18next';

export type TicketTab = 'types' | 'seats';
const order: TicketTab[] = ['types', 'seats'];

/** Tabs between ticket types and seat assignment, with arrow, Home and End keys that move focus. */
export function TicketTabs({
  label,
  active,
  onChange,
  unassignedSeats,
}: {
  label: string;
  active: TicketTab;
  onChange: (tab: TicketTab) => void;
  unassignedSeats: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="ticket-tabs" role="tablist" aria-label={label}>
      {order.map((tab, index) => (
        <button
          key={tab}
          type="button"
          role="tab"
          id={`ticket-tab-${tab}`}
          aria-selected={active === tab}
          aria-controls={`ticket-panel-${tab}`}
          tabIndex={active === tab ? 0 : -1}
          onClick={() => onChange(tab)}
          onKeyDown={(event) => {
            let next: TicketTab | undefined;
            if (event.key === 'ArrowRight') next = order[(index + 1) % order.length];
            else if (event.key === 'ArrowLeft')
              next = order[(index + order.length - 1) % order.length];
            else if (event.key === 'Home') next = order[0];
            else if (event.key === 'End') next = order[order.length - 1];
            if (!next) return;
            event.preventDefault();
            onChange(next);
            document.getElementById(`ticket-tab-${next}`)?.focus();
          }}
        >
          {tab === 'types' ? t('performances:ticketTypesTab') : t('performances:assignSeatsTab')}
          {tab === 'seats' && unassignedSeats > 0 && (
            <span className="ticket-tab-count">{unassignedSeats}</span>
          )}
        </button>
      ))}
    </div>
  );
}
