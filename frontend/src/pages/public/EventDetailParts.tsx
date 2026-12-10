import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Minus, Plus } from 'lucide-react';
import DOMPurify from 'dompurify';
import { isRequestCanceled } from '../../api/client';
import { getDiscoveryEvents, getLayout, type Layout } from '../../api/performances';
import {
  Badge,
  Button,
  ButtonLink,
  BuyerState,
  Callout,
  EventCard,
  SectionHeading,
} from '../../components/audience';
import { concertSaleState, type ConcertSaleState } from '../../features/concert/concertSale';
import {
  canPurchase,
  groupByMonth,
  type DateSaleState,
  type DetailDate,
} from '../../features/event/eventDetail';
import type { DateInfo, TicketRow } from '../../features/event/useEventDetail';
import { AllInPriceNote, PriceFrom } from '../../features/price/AllInPrice';
import { formatPrice } from '../../features/price/price';
import { useCountdown } from '../../hooks/useCountdown';
import { formatLanguage } from '../../i18n';
import { formatInZone, stateLabels, stateTones, zoneColor } from '../../features/event/eventFormat';

export function DateCards({
  dates,
  selectedId,
  states,
  infos,
  onSelect,
}: {
  dates: DetailDate[];
  selectedId: string | undefined;
  states: Record<string, DateSaleState>;
  infos: Record<string, DateInfo>;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation('event-detail');
  if (!dates.length) return <BuyerState tone="empty">{t('event-detail:datesEmpty')}</BuyerState>;
  const groups =
    dates.length > 6 ? groupByMonth(dates, formatLanguage()) : [{ key: 'all', label: '', dates }];
  return (
    <div className="evd-date-groups">
      {groups.map((group) => (
        <div key={group.key} role="group" aria-label={group.label || t('event-detail:datesTitle')}>
          {group.label ? <h3 className="evd-month">{group.label}</h3> : null}
          <ul className="evd-dates">
            {group.dates.map((date) => {
              const state = states[date.id];
              const info = infos[date.id];
              const selected = date.id === selectedId;
              return (
                <li key={date.id}>
                  <button
                    type="button"
                    className="evd-date"
                    aria-pressed={selected}
                    data-selected={selected || undefined}
                    data-state={state}
                    onClick={() => onSelect(date.id)}
                  >
                    <span className="evd-date-block" aria-hidden="true">
                      <span>{formatInZone(date.startsAt, date.timezone, 'month')}</span>
                      <strong>{formatInZone(date.startsAt, date.timezone, 'dayNumber')}</strong>
                    </span>
                    <span className="evd-date-text">
                      <span className="evd-date-day">
                        {formatInZone(date.startsAt, date.timezone, 'day')}
                        {' · '}
                        {formatInZone(date.startsAt, date.timezone, 'time')}
                      </span>
                      <span className="evd-date-venue">
                        {[
                          date.venueName,
                          date.doorsOpenAt
                            ? t('event-detail:doors', {
                                time: formatInZone(date.doorsOpenAt, date.timezone, 'time'),
                              })
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {info?.minPrice != null ? (
                        <PriceFrom
                          amount={info.minPrice}
                          currency={info.currency}
                          className="evd-date-price"
                        />
                      ) : null}
                      <span className="evd-date-state" data-tone={stateTones[state]}>
                        {state === 'upcoming'
                          ? t('event-detail:state_upcoming', {
                              time: formatInZone(date.saleStartAt, date.timezone, 'full'),
                            })
                          : t(stateLabels[state])}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function TicketList({
  rows,
  loading,
  failed,
  state,
  onRetry,
}: {
  rows: TicketRow[];
  loading: boolean;
  failed: boolean;
  state: DateSaleState;
  onRetry: () => void;
}) {
  const { t } = useTranslation('event-detail');
  if (loading)
    return (
      <div role="status">
        <span className="sr-only">{t('event-detail:ticketsLoading')}</span>
        <div className="aud-skeleton-rows" aria-hidden="true">
          <span className="aud-skeleton" />
          <span className="aud-skeleton" />
          <span className="aud-skeleton" />
        </div>
      </div>
    );
  if (failed)
    return (
      <BuyerState
        tone="error"
        actions={<Button onClick={onRetry}>{t('event-detail:retry')}</Button>}
      >
        {t('event-detail:ticketsFailed')}
      </BuyerState>
    );
  if (!rows.length) return <BuyerState tone="empty">{t('event-detail:ticketsEmpty')}</BuyerState>;
  const sellable = state === 'on-sale' || state === 'waiting-room' || state === 'upcoming';
  return (
    <>
      <ul className="evd-tickets">
        {rows.map((row) => {
          const label =
            row.available <= 0
              ? t('event-detail:soldOut')
              : !sellable
                ? t('event-detail:unavailable')
                : row.available <= 10
                  ? t('event-detail:fewLeft', { count: row.available })
                  : t('event-detail:available');
          const limit = row.maxPerAccount
            ? t('event-detail:limit', { count: row.maxPerAccount })
            : null;
          const tone =
            row.available <= 0
              ? 'neutral'
              : !sellable
                ? 'neutral'
                : row.available <= 10
                  ? 'warning'
                  : 'success';
          return (
            <li key={row.id} className="evd-ticket" data-soldout={row.available <= 0 || undefined}>
              <span className="evd-dot" data-tone={tone} aria-hidden="true" />
              <div className="evd-ticket-body">
                <span className="evd-ticket-name">
                  <strong>{row.name}</strong>
                  <Badge tone={tone}>{label}</Badge>
                </span>
                <span className="evd-muted">{[row.group, limit].filter(Boolean).join(' · ')}</span>
              </div>
              <span className="evd-ticket-price">
                <strong>{formatPrice(row.price, row.currency)}</strong>
                <small>{t('event-detail:allInShort')}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="sr-only">{t('shared:price_feesIncluded')}</p>
    </>
  );
}

/** Read-only overview of the performance layout, or the legacy sanitized SVG. */
export function VenueMap({ date, svg }: { date: DetailDate; svg: string | null }) {
  const { t } = useTranslation('event-detail');
  const [layout, setLayout] = useState<{ id: string; layout: Layout | null } | null>(null);
  const performanceId =
    svg || date.legacyConcertId || date.layoutVersion === null ? undefined : date.id;
  useEffect(() => {
    if (!performanceId) return;
    const controller = new AbortController();
    getLayout(performanceId, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setLayout({ id: performanceId, layout: value });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !isRequestCanceled(error))
          setLayout({ id: performanceId, layout: null });
      });
    return () => controller.abort();
  }, [performanceId]);
  const clean = useMemo(
    () => (svg ? DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } }) : ''),
    [svg],
  );
  const current = layout && layout.id === performanceId ? layout.layout : null;
  if (!clean && !current?.sections.length) return null;
  const label = t('event-detail:mapLabel', { venue: date.venueName });
  return (
    <section className="evd-section" aria-labelledby="evd-map-title">
      <SectionHeading id="evd-map-title" title={t('event-detail:mapTitle')} />
      {clean ? (
        <div
          className="evd-map"
          role="img"
          aria-label={label}
          dangerouslySetInnerHTML={{ __html: clean }}
        />
      ) : current ? (
        <div className="evd-map-layout">
          <svg
            className="evd-map"
            viewBox={`0 0 ${current.width} ${current.height}`}
            role="img"
            aria-label={label}
          >
            {current.backgroundUrl ? (
              <image
                href={current.backgroundUrl}
                width={current.width}
                height={current.height}
                opacity={0.35}
              />
            ) : null}
            {current.shapes.map((shape, index) => (
              <polygon
                key={index}
                className="evd-map-shape"
                points={shape.points.map((point) => point.x + ',' + point.y).join(' ')}
              />
            ))}
            {current.sections.map((section) => (
              <polygon
                key={section.id}
                points={section.points.map((point) => point.x + ',' + point.y).join(' ')}
                fill={zoneColor(section.label)}
                fillOpacity={0.55}
                stroke={zoneColor(section.label)}
                strokeWidth={2}
              />
            ))}
          </svg>
          <ul className="evd-legend" aria-label={t('event-detail:mapLegend')}>
            {current.sections.map((section) => (
              <li key={section.id}>
                <span
                  className="evd-swatch"
                  style={{ background: zoneColor(section.label) }}
                  aria-hidden="true"
                />
                <span>
                  <strong>{section.label}</strong>
                  <span className="evd-muted">
                    {' · '}
                    {section.kind === 'GA'
                      ? t('event-detail:mapKindGeneral')
                      : t('event-detail:mapKindAssigned')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="evd-muted">{t('event-detail:mapNote')}</p>
    </section>
  );
}

function OpensCountdown({ at }: { at: string }) {
  const { t } = useTranslation('event-detail');
  const countdown = useCountdown(at);
  if (countdown.isExpired || countdown.remainingMs <= 0 || countdown.remainingMs > 86_400_000)
    return null;
  return <p className="evd-muted">{t('event-detail:opensIn', { time: countdown.formatted })}</p>;
}

export type PanelRole = 'guest' | 'buyer' | 'staff' | 'loading';

export function TicketPanel({
  date,
  state,
  minPrice,
  currency,
  role,
  preview,
  quantity,
  limit,
  onQuantity,
  purchasePath,
}: {
  date: DetailDate | undefined;
  state: DateSaleState;
  minPrice: number | null;
  currency?: string | null;
  role: PanelRole;
  preview: boolean;
  quantity: number;
  limit: number;
  onQuantity: (value: number) => void;
  purchasePath: string;
}) {
  const { t } = useTranslation('event-detail');
  const buyable = canPurchase(state) && !preview;
  const search = '?qty=' + quantity;
  const hints: Partial<Record<DateSaleState, string>> = {
    'sold-out': 'hintSoldOut',
    cancelled: 'hintCancelled',
    paused: 'hintPaused',
    closed: 'hintClosed',
  };
  const ctaLabels: Partial<Record<DateSaleState, string>> = {
    'sold-out': 'ctaSoldOut',
    cancelled: 'ctaCancelled',
    paused: 'ctaPaused',
    closed: 'ctaClosed',
  };
  let action;
  if (!date) action = null;
  else if (preview) action = null;
  else if (buyable && role === 'staff') action = null;
  else if (buyable && role === 'guest')
    action = (
      <ButtonLink
        variant="primary"
        to="/login"
        state={{ from: { pathname: purchasePath + '/waiting-room', search } }}
      >
        {t('event-detail:ctaSignIn')}
      </ButtonLink>
    );
  else if (buyable)
    action =
      role === 'loading' ? (
        <Button variant="primary" disabled>
          {t('event-detail:ctaBuy')}
        </Button>
      ) : (
        <ButtonLink variant="primary" to={purchasePath + '/waiting-room' + search}>
          {t(state === 'waiting-room' ? 'ctaWaitingRoom' : 'ctaBuy')}
        </ButtonLink>
      );
  else if (state === 'upcoming')
    action = (
      <Button disabled>
        {t('event-detail:ctaOpens', {
          time: formatInZone(date.saleStartAt, date.timezone, 'full'),
        })}
      </Button>
    );
  else action = <Button disabled>{t(ctaLabels[state] ?? 'ctaClosed')}</Button>;

  return (
    <aside className="evd-panel" aria-labelledby="evd-panel-title">
      <h2 id="evd-panel-title">{t('event-detail:panelTitle')}</h2>
      {date ? (
        <p className="evd-panel-date">
          <strong>{formatInZone(date.startsAt, date.timezone, 'full')}</strong>
          <span className="evd-muted">{date.venueName}</span>
        </p>
      ) : null}
      <p className="evd-chip" role="status">
        <Badge tone={stateTones[state]} dot={state === 'on-sale'}>
          {state === 'upcoming' && date
            ? t('event-detail:state_upcoming', {
                time: formatInZone(date.saleStartAt, date.timezone, 'full'),
              })
            : t(stateLabels[state])}
        </Badge>
      </p>
      {state === 'upcoming' && date ? <OpensCountdown at={date.saleStartAt} /> : null}
      {minPrice != null ? (
        <div className="evd-panel-price">
          <PriceFrom amount={minPrice} currency={currency} />
          <AllInPriceNote />
        </div>
      ) : null}
      {buyable && role !== 'staff' ? (
        <div className="evd-qty">
          <span id="evd-qty-label">{t('event-detail:quantity')}</span>
          <div className="evd-qty-controls" role="group" aria-labelledby="evd-qty-label">
            <button
              type="button"
              className="evd-qty-button"
              aria-label={t('event-detail:quantityDecrease')}
              disabled={quantity <= 1}
              onClick={() => onQuantity(quantity - 1)}
            >
              <Minus size={18} aria-hidden="true" />
            </button>
            <output aria-live="polite">{quantity}</output>
            <button
              type="button"
              className="evd-qty-button"
              aria-label={t('event-detail:quantityIncrease')}
              disabled={quantity >= limit}
              onClick={() => onQuantity(quantity + 1)}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
          <span className="evd-muted">{t('event-detail:quantityLimit', { count: limit })}</span>
        </div>
      ) : null}
      <div className="evd-panel-action">{action}</div>
      {preview ? <p className="evd-muted">{t('event-detail:previewPanel')}</p> : null}
      {buyable && role === 'guest' ? (
        <p className="evd-muted">{t('event-detail:signInHint')}</p>
      ) : null}
      {buyable && role === 'staff' ? (
        <Callout tone="info" title={t('event-detail:staffNotice')} />
      ) : null}
      {!buyable && !preview && hints[state] ? (
        <p className="evd-muted">{t(hints[state]!)}</p>
      ) : null}
    </aside>
  );
}

function relatedState(
  item: Parameters<typeof concertSaleState>[0] & { salesSuspended?: boolean },
  now: number,
): ConcertSaleState {
  const state = concertSaleState(item, now);
  return item.salesSuspended && (state === 'on-sale' || state === 'waiting-room')
    ? 'paused'
    : state;
}

export function RelatedEvents({ excludeIds }: { excludeIds: string[] }) {
  const { t } = useTranslation('event-detail');
  const [items, setItems] = useState<
    Awaited<ReturnType<typeof getDiscoveryEvents>>['content'] | null
  >(null);
  const key = excludeIds.join(',');
  useEffect(() => {
    const controller = new AbortController();
    getDiscoveryEvents('', 0, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setItems(page.content);
      })
      .catch(() => {
        if (!controller.signal.aborted) setItems([]);
      });
    return () => controller.abort();
  }, [key]);
  const now = Date.now();
  const related = (items ?? [])
    .filter((item) => !excludeIds.includes(item.id) && !excludeIds.includes(item.eventId ?? ''))
    .filter((item) => ['on-sale', 'upcoming', 'waiting-room'].includes(relatedState(item, now)))
    .slice(0, 3);
  if (items && !related.length) return null;
  return (
    <section className="evd-section" aria-labelledby="evd-related-title">
      <SectionHeading
        id="evd-related-title"
        title={t('event-detail:relatedTitle')}
        action={
          <ButtonLink to="/events" variant="secondary">
            {t('event-detail:seeAll')}
          </ButtonLink>
        }
      />
      {items ? (
        <div className="dc-grid" data-columns="3">
          {related.map((item) => (
            <EventCard
              key={item.id}
              event={{
                id: item.id,
                title: item.title,
                venue: item.venueName,
                href: item.eventId
                  ? '/events/' +
                    encodeURIComponent(item.eventId) +
                    '?performance=' +
                    encodeURIComponent(item.id)
                  : '/events/' + encodeURIComponent(item.id),
                eventDate: item.eventDate,
                status: relatedState(item, now),
                image: item.posterUrl,
              }}
            />
          ))}
        </div>
      ) : (
        <div role="status">
          <span className="sr-only">{t('event-detail:relatedLoading')}</span>
          <div className="dc-grid" data-columns="3" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <div className="dc-skeleton-card" key={index}>
                <span className="aud-skeleton" />
                <span className="aud-skeleton" />
                <span className="aud-skeleton" />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
