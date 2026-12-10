import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RemoteImage } from '../../components/RemoteImage';
import { Badge, PosterFallback, type BadgeTone } from '../../components/audience';
import { eventSaleLabels, type ConcertSaleState } from '../../features/concert/concertSale';
import { primaryLabel } from '../../features/discovery/classification';
import { eventCard } from '../../features/discovery/cards';
import type { DiscoveryConcert } from '../../features/discovery/filters';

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

/** A featured event tile in the home hero: poster under a dark gradient, status and category, title. */
export function HighlightCard({ concert, now }: { concert: DiscoveryConcert; now: number }) {
  const { t } = useTranslation('public');
  const card = eventCard(concert, now);
  const category = primaryLabel({ segment: card.segment, primaryGenre: card.genre }, t);
  const label = [category, t(eventSaleLabels[card.status])].filter(Boolean).join(' · ');
  return (
    <Link className="ad-tile" to={card.href}>
      {card.image ? (
        <RemoteImage src={card.image} alt="" width={480} height={270} loading="lazy" />
      ) : (
        <PosterFallback title={card.title} />
      )}
      <span className="ad-tile-text">
        <span className="ad-eyebrow">{label}</span>
        <strong>{card.title}</strong>
      </span>
    </Link>
  );
}
