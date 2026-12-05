import { Map as MapIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DraftLayout, SaleDraft } from '../../api/performanceManagement';
import { formatMoney, numberFormatter } from '../../data/formatters';
import type { SellingModel } from './performanceSetup';
import { sellingModelLabels } from './performanceSetup';
import './PerformanceTickets.css';

const number = numberFormatter();

export function PerformanceTicketSummary({
  model,
  sale,
  layout,
  disabled,
  onOpenMap,
}: {
  model: SellingModel | null;
  sale: SaleDraft;
  layout: DraftLayout | null;
  disabled: boolean;
  onOpenMap?: () => void;
}) {
  const { t } = useTranslation();
  const capacity = sale.groups.reduce((total, group) => total + group.capacity, 0);
  const prices = sale.offers.map((offer) => offer.price).filter((price) => price > 0);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const stats = [
    { label: t('performances:summaryModel'), value: model ? t(sellingModelLabels[model]) : '–' },
    { label: t('performances:summaryCapacity'), value: number.format(capacity) },
    { label: t('performances:summaryTicketTypes'), value: number.format(sale.offers.length) },
    {
      label: t('performances:summaryPrices'),
      value: prices.length
        ? low === high
          ? formatMoney(low, 'VND')
          : `${formatMoney(low, 'VND')} – ${formatMoney(high, 'VND')}`
        : '–',
    },
  ];
  return (
    <section className="ticket-summary" aria-label={t('performances:summaryLabel')}>
      <dl className="ticket-summary-stats">
        {stats.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
          </div>
        ))}
      </dl>
      {onOpenMap && (
        <button type="button" className="ticket-map-entry" disabled={disabled} onClick={onOpenMap}>
          {layout && layout.sections.length > 0 ? (
            <MapThumbnail layout={layout} />
          ) : (
            <span className="ticket-map-thumb ticket-map-thumb-empty" aria-hidden>
              <MapIcon size={22} />
            </span>
          )}
          <span>{layout ? t('performances:editSeatingMap') : t('performances:addSeatingMap')}</span>
        </button>
      )}
    </section>
  );
}

function MapThumbnail({ layout }: { layout: DraftLayout }) {
  const points = layout.sections.flatMap((section) => section.points);
  if (!points.length) return null;
  const x = Math.min(...points.map((point) => point.x));
  const y = Math.min(...points.map((point) => point.y));
  const width = Math.max(1, Math.max(...points.map((point) => point.x)) - x);
  const height = Math.max(1, Math.max(...points.map((point) => point.y)) - y);
  return (
    <svg
      className="ticket-map-thumb"
      viewBox={`${x - 4} ${y - 4} ${width + 8} ${height + 8}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    >
      {layout.sections.map((section) => (
        <polygon
          key={section.id}
          data-kind={section.kind}
          points={section.points.map((point) => `${point.x},${point.y}`).join(' ')}
        />
      ))}
    </svg>
  );
}
