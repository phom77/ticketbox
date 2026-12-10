import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  getConcert,
  getConcertTicketTypes,
  type ConcertDetail,
  type TicketType,
} from '../../api/concerts';
import { getEventPreview } from '../../api/eventContent';
import { getSaleDraft, type SaleDraft } from '../../api/performanceManagement';
import {
  getAvailability,
  getEvent,
  type Availability,
  type EventDetails,
} from '../../api/performances';
import { getConcertPreview } from '../../api/publication';
import { currentLanguage } from '../../i18n';
import { concertDescription, concertTitle } from '../concert/concertText';
import { useTicketAvailability } from '../concert/useTicketAvailability';
import type { DetailDate, EventDetailModel } from './eventDetail';

export type DetailSource = EventDetailModel & {
  inlineTypes: TicketType[] | null;
  /** Ticket rows of each date read from the organizer's sale setup, for previews of native events. */
  previewRows?: Record<string, TicketRow[]>;
  /** The legacy concert read, kept so its title and description follow the selected language. */
  concert?: ConcertDetail;
};

export function legacyModel(concert: ConcertDetail): DetailSource {
  return {
    eventId: null,
    title: concertTitle(concert),
    description: concertDescription(concert),
    artistBio: concert.artistBio,
    segment: null,
    primaryGenre: null,
    genres: [],
    posterUrl: concert.posterUrl,
    organizer: concert.organizationName?.trim() || null,
    seatMapSvg: concert.seatMapSvg,
    inlineTypes: concert.ticketTypes?.length ? concert.ticketTypes : null,
    concert,
    dates: [
      {
        id: concert.id,
        startsAt: concert.eventDate,
        endsAt: null,
        timezone: null,
        venueName: concert.venueName,
        venueAddress: concert.venueAddress || null,
        spaceName: null,
        doorsOpenAt: concert.doorsOpenAt,
        saleStartAt: concert.saleStartAt,
        saleEndAt: concert.saleEndAt,
        status: concert.status,
        salesSuspended: false,
        maxPerAccount: null,
        legacyConcertId: concert.id,
      },
    ],
  };
}

export function eventModel(event: EventDetails): DetailSource {
  return {
    eventId: event.id,
    title: event.title,
    description: event.description,
    artistBio: event.artistBio ?? null,
    segment: event.segment ?? event.category ?? null,
    primaryGenre: event.primaryGenre ?? null,
    genres: event.genres ?? [],
    posterUrl: event.posterUrl ?? null,
    organizer: null,
    seatMapSvg: null,
    inlineTypes: null,
    translations: event.translations,
    ageRating: event.ageRating ?? null,
    refundPolicy: event.refundPolicy ?? null,
    dates: [...event.performances]
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
      .map((performance) => ({
        id: performance.id,
        startsAt: performance.startsAt,
        endsAt: performance.endsAt,
        timezone: performance.timezone,
        venueName: performance.venueName,
        venueAddress: performance.venueAddress ?? null,
        spaceName: performance.spaceName ?? null,
        doorsOpenAt: performance.doorsOpenAt ?? null,
        saleStartAt: performance.saleStartAt,
        saleEndAt: performance.saleEndAt,
        status: performance.status,
        salesSuspended: performance.salesSuspended,
        maxPerAccount: performance.maxPerAccount ?? null,
        legacyConcertId: performance.legacyConcertId,
        layoutVersion: performance.layoutVersion,
      })),
  };
}

/** Ticket rows of an organizer's sale setup: each active offer with its group's capacity. */
export function saleDraftRows(sale: SaleDraft): TicketRow[] {
  return sale.offers
    .filter((offer) => offer.active)
    .map((offer) => {
      const group = sale.groups.find((entry) => entry.id === offer.groupId);
      return {
        id: offer.id,
        name: offer.name,
        group: group?.sectionLabel ?? null,
        price: offer.price,
        currency: offer.currency,
        available: group?.capacity ?? 0,
        color: null,
        maxPerAccount: null,
      };
    });
}

/** A private preview: the organizer's event with its drafts, or its staged revision. */
async function loadPreview(id: string, revision: boolean, signal: AbortSignal) {
  const event = await getEventPreview(id, revision, signal);
  const model = eventModel(event);
  const legacyId = model.dates.length === 1 ? model.dates[0].legacyConcertId : null;
  if (legacyId) {
    try {
      return mergeConcert(model, legacyModel(await getConcertPreview(legacyId, signal)));
    } catch (error) {
      if (signal.aborted) throw error;
      return model;
    }
  }
  const rows: Record<string, TicketRow[]> = {};
  await Promise.all(
    model.dates.slice(0, 24).map((date) =>
      getSaleDraft(date.id, signal)
        .then((sale) => {
          rows[date.id] = saleDraftRows(sale);
        })
        .catch(() => undefined),
    ),
  );
  return { ...model, previewRows: rows };
}

function mergeConcert(model: DetailSource, concert: DetailSource): DetailSource {
  return {
    ...model,
    title: concert.title,
    description: concert.description,
    concert: concert.concert,
    artistBio: concert.artistBio,
    posterUrl: model.posterUrl ?? concert.posterUrl,
    organizer: concert.organizer,
    seatMapSvg: concert.seatMapSvg,
    inlineTypes: concert.inlineTypes,
  };
}

/** The Event + Performance model first; a legacy concert id that has no event falls back to the concert. */
export async function loadDetail(
  id: string,
  preview: boolean,
  signal: AbortSignal,
  revision = false,
) {
  if (preview) return loadPreview(id, revision, signal);
  let event: EventDetails;
  try {
    event = await getEvent(id, signal);
  } catch (error) {
    if (!(error instanceof ApiClientError) || error.status !== 404) throw error;
    return legacyModel(await getConcert(id, signal));
  }
  if (!Array.isArray(event?.performances)) return legacyModel(await getConcert(id, signal));
  const model = eventModel(event);
  // Catalog maps each legacy concert to an event with one performance (ADR 0003). The concert
  // read still owns its poster, organizer, artist bio, seat map and ticket types.
  const legacyId = model.dates.length === 1 ? model.dates[0].legacyConcertId : null;
  if (!legacyId) return model;
  try {
    return mergeConcert(model, legacyModel(await getConcert(legacyId, signal)));
  } catch (error) {
    if (signal.aborted) throw error;
    return model;
  }
}

export function useEventDetail(id: string, preview: boolean, revision = false) {
  const [source, setSource] = useState<DetailSource | null>(null);
  const [error, setError] = useState<'unavailable' | 'temporary' | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadDetail(id, preview, controller.signal, revision)
      .then((model) => {
        if (!controller.signal.aborted) setSource(model);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        setError(
          failure instanceof ApiClientError && [403, 404].includes(failure.status)
            ? 'unavailable'
            : 'temporary',
        );
      });
    return () => controller.abort();
  }, [id, preview, revision, reloadKey]);
  const retry = useCallback(() => {
    setError(null);
    setReloadKey((key) => key + 1);
  }, []);
  const { i18n } = useTranslation();
  const localized = useMemo(() => {
    if (source?.concert)
      return {
        ...source,
        title: concertTitle(source.concert),
        description: concertDescription(source.concert),
      };
    if (source?.translations) {
      const text = source.translations[currentLanguage()];
      return {
        ...source,
        title: text?.title || source.title,
        description: text?.description || source.description,
      };
    }
    return source;
    // The language is read at call time; i18n.language is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, i18n.language]);
  return { source: localized, error, retry };
}

export type TicketRow = {
  id: string;
  name: string;
  group: string | null;
  price: number;
  currency?: string | null;
  available: number;
  color: string | null;
  maxPerAccount: number | null;
};

const typeRow = (type: TicketType): TicketRow => ({
  id: type.id,
  name: type.name,
  group: null,
  price: type.price,
  currency: type.currency,
  available: type.availableQty,
  color: type.zoneColor || null,
  maxPerAccount: type.maxPerAccount || null,
});

export function availabilityRows(availability: Availability): TicketRow[] {
  return availability.groups.flatMap((group) =>
    group.offers
      .filter((offer) => offer.active)
      .map((offer) => ({
        id: offer.id,
        name: offer.name,
        group: group.sectionLabel,
        price: offer.price,
        currency: offer.currency ?? availability.currency,
        available: group.available,
        color: null,
        maxPerAccount: null,
      })),
  );
}

export const isSoldOut = (rows: TicketRow[]) =>
  rows.length > 0 && rows.every((row) => row.available <= 0);

const PERFORMANCE_POLL_MS = 5_000;

/** Live ticket rows of the selected date: legacy concerts and performances use their own availability API. */
export function useTicketRows(
  source: DetailSource | null,
  date: DetailDate | undefined,
  preview: boolean,
) {
  const legacyId = date?.legacyConcertId ?? undefined;
  const [refreshKey, setRefreshKey] = useState(0);
  const retry = useCallback(() => setRefreshKey((key) => key + 1), []);
  const live = useTicketAvailability(!preview && legacyId ? legacyId : undefined, refreshKey);
  const [perf, setPerf] = useState<{
    id: string;
    availability: Availability | null;
    failed: boolean;
  } | null>(null);
  const performanceId = !preview && date && !legacyId ? date.id : undefined;
  useEffect(() => {
    if (!performanceId) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let inFlight = false;
    const poll = () => {
      if (inFlight) return;
      inFlight = true;
      getAvailability(performanceId, controller.signal)
        .then((availability) => {
          if (!controller.signal.aborted)
            setPerf({ id: performanceId, availability, failed: false });
        })
        .catch((failure: unknown) => {
          if (controller.signal.aborted || isRequestCanceled(failure)) return;
          setPerf((current) => ({
            id: performanceId,
            availability: current?.id === performanceId ? current.availability : null,
            failed: true,
          }));
        })
        .finally(() => {
          inFlight = false;
          if (!controller.signal.aborted && document.visibilityState === 'visible')
            timer = window.setTimeout(poll, PERFORMANCE_POLL_MS);
        });
    };
    poll();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        window.clearTimeout(timer);
        poll();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [performanceId, refreshKey]);

  return useMemo(() => {
    if (preview)
      return {
        rows: (date && source?.previewRows?.[date.id]) || (source?.inlineTypes ?? []).map(typeRow),
        loading: false,
        failed: false,
        soldOut: false,
        retry,
      };
    if (legacyId) {
      const rows = live.ticketTypes.filter((type) => type.isActive).map(typeRow);
      return {
        rows,
        loading: live.loading && !rows.length,
        failed: live.initialLoadFailed && !rows.length,
        soldOut: isSoldOut(rows),
        retry,
      };
    }
    const current = perf && perf.id === performanceId ? perf : null;
    const rows = current?.availability ? availabilityRows(current.availability) : [];
    return {
      rows,
      loading: Boolean(performanceId) && !current,
      failed: Boolean(current?.failed) && !current?.availability,
      soldOut: isSoldOut(rows),
      retry,
    };
  }, [preview, source, date, legacyId, live, perf, performanceId, retry]);
}

export type DateInfo = { minPrice: number | null; currency?: string | null; soldOut: boolean };

/** From-prices and sold-out flags for the date cards, loaded once per date. */
export function useDateInfos(source: DetailSource | null, preview: boolean) {
  const [infos, setInfos] = useState<Record<string, DateInfo>>({});
  useEffect(() => {
    if (!source || preview || source.dates.length < 2) return;
    const controller = new AbortController();
    const loaded = (date: DetailDate) => {
      const done = (rows: TicketRow[]) => {
        const open = rows.filter((row) => row.available > 0);
        const prices = (open.length ? open : rows).map((row) => row.price);
        return {
          minPrice: prices.length ? Math.min(...prices) : null,
          currency: rows[0]?.currency,
          soldOut: isSoldOut(rows),
        };
      };
      return date.legacyConcertId
        ? getConcertTicketTypes(date.legacyConcertId, controller.signal).then((types) =>
            done(types.filter((type) => type.isActive).map(typeRow)),
          )
        : getAvailability(date.id, controller.signal).then((availability) =>
            done(availabilityRows(availability)),
          );
    };
    for (const date of source.dates.slice(0, 24)) {
      loaded(date)
        .then((info) => {
          if (!controller.signal.aborted) setInfos((current) => ({ ...current, [date.id]: info }));
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [source, preview]);
  return infos;
}
