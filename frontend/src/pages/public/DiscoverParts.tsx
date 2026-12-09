import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RemoteImage } from '../../components/RemoteImage';
import { Badge, PosterFallback, type BadgeTone } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import { eventSaleLabels, type ConcertSaleState } from '../../features/concert/concertSale';
import { eventCard } from '../../features/discovery/cards';
import type { DiscoveryConcert } from '../../features/discovery/filters';
import { formatPrice } from '../../features/price/price';

const saleTones: Record<ConcertSaleState, BadgeTone> = {
  'on-sale': 'success',
  upcoming: 'info',
  'waiting-room': 'info',
  'sold-out': 'warning',
  closed: 'neutral',
  paused: 'warning',
  cancelled: 'danger',
};

/** The sale state as a status pill, with the same tone everywhere it appears. */
export function SaleStateBadge({ state }: { state: ConcertSaleState }) {
  const { t } = useTranslation('public');
  return <Badge tone={saleTones[state]}>{t(eventSaleLabels[state])}</Badge>;
}

/** Placeholder event cards while a list loads, with one status message for assistive technology. */
export function EventGridSkeleton({ count = 4, label }: { count?: number; label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className="dc-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div className="dc-skeleton-card" key={index}>
            <span className="aud-skeleton" />
            <span className="aud-skeleton" />
            <span className="aud-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Placeholder for the event detail page: title, summary and a few blocks. */
export function DetailSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className="dc-skeleton-detail" aria-hidden="true">
        <span className="aud-skeleton" data-size="title" />
        <span className="aud-skeleton" />
        <span className="aud-skeleton" />
        <span className="aud-skeleton" data-size="block" />
        <span className="aud-skeleton" data-size="block" />
      </div>
    </div>
  );
}

/** A featured event on the home page: poster (or fallback), status, date and place. */
export function HighlightCard({
  concert,
  now,
  large,
}: {
  concert: DiscoveryConcert;
  now: number;
  large: boolean;
}) {
  const { t } = useTranslation('public');
  const card = eventCard(concert, now);
  const hasPrice = typeof card.minPrice === 'number' && card.status !== 'cancelled';
  return (
    <Link className="dc-highlight" data-large={large ? 'true' : undefined} to={card.href}>
      <span className="dc-highlight-media">
        {card.image ? (
          <RemoteImage
            src={card.image}
            alt=""
            width={large ? 960 : 480}
            height={large ? 540 : 270}
            loading={large ? 'eager' : 'lazy'}
          />
        ) : (
          <PosterFallback title={card.title} />
        )}
        <span className="dc-highlight-badge">
          <SaleStateBadge state={card.status} />
        </span>
      </span>
      <span className="dc-highlight-body">
        <strong>{card.title}</strong>
        <span className="dc-highlight-when">
          <EventDateText value={card.eventDate} />
        </span>
        <span className="dc-highlight-place">
          {[card.venue, card.city].filter(Boolean).join(' · ')}
        </span>
        {hasPrice ? (
          <span className="dc-highlight-place">
            {t('public:discovery_fromPrice', {
              price: formatPrice(card.minPrice as number, card.currency),
            })}
            <span className="sr-only"> {t('shared:price_feesIncluded')}</span>
          </span>
        ) : null}
      </span>
    </Link>
  );
}

const whenFormat = dateFormatter({
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function EventDateText({ value }: { value: string }) {
  const { t } = useTranslation('public');
  const date = Date.parse(value);
  if (!Number.isFinite(date)) return <>{t('public:discovery_dateToBeAnnounced')}</>;
  return <time dateTime={value}>{whenFormat.format(date)}</time>;
}
