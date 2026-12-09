import { eventPath } from '../../api/performances';
import type { EventCardItem } from '../../components/EventCard';
import { concertTitle } from '../concert/concertText';
import { daysFromToday, discoverySaleState, type DiscoveryConcert } from './filters';

export function discoveryHref(concert: DiscoveryConcert) {
  return concert.performance
    ? `${eventPath(concert.performance.eventId)}?performance=${encodeURIComponent(concert.id)}`
    : `/concerts/${encodeURIComponent(concert.id)}`;
}

export function eventCard(
  concert: DiscoveryConcert,
  now: number,
  withDayBadge = false,
): EventCardItem & { href: string } {
  const status = discoverySaleState(concert, now);
  const date = Date.parse(concert.eventDate);
  const day = withDayBadge && Number.isFinite(date) ? daysFromToday(date, now) : -1;
  return {
    id: concert.id,
    title: concertTitle(concert),
    venue: concert.venueName,
    city: concert.city,
    segment: concert.segment,
    genre: concert.primaryGenre,
    href: discoveryHref(concert),
    eventDate: concert.eventDate,
    image: concert.posterUrl,
    status,
    minPrice: concert.minPrice,
    currency: concert.currency,
    performanceCount: concert.performanceCount,
    dayBadge: day === 0 ? 'today' : day === 1 ? 'tomorrow' : null,
  };
}

export type HomeRows = {
  highlights: DiscoveryConcert[];
  thisWeek: DiscoveryConcert[];
  onSale: DiscoveryConcert[];
  comingSoon: DiscoveryConcert[];
  soldOut: DiscoveryConcert[];
};

/** Splits the upcoming events into the home page groups; no extra Catalog field is needed. */
export function homeRows(concerts: DiscoveryConcert[], now: number): HomeRows {
  const state = (concert: DiscoveryConcert) => discoverySaleState(concert, now);
  const onSale = concerts.filter((concert) => state(concert) === 'on-sale');
  // The mosaic always fills: on-sale events first, then upcoming ones, pictures before none.
  const comingSoon = concerts.filter((concert) => state(concert) === 'upcoming');
  const highlights = [...onSale, ...comingSoon]
    .map((concert, index) => ({ concert, index }))
    .sort(
      (a, b) => Number(!a.concert.posterUrl) - Number(!b.concert.posterUrl) || a.index - b.index,
    )
    .map(({ concert }) => concert)
    .slice(0, 5);
  const thisWeek = concerts.filter((concert) => {
    const date = Date.parse(concert.eventDate);
    if (!Number.isFinite(date) || ['closed', 'cancelled'].includes(state(concert))) return false;
    const days = daysFromToday(date, now);
    return days >= 0 && days < 7;
  });
  return {
    highlights,
    thisWeek,
    onSale,
    comingSoon,
    soldOut: concerts.filter((concert) => state(concert) === 'sold-out'),
  };
}
