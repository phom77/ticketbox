import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CalendarPlus, MapPin, Share2 } from 'lucide-react';
import { RemoteImage } from '../../components/RemoteImage';
import { BuyerInformationLinks } from '../../components/BuyerInformationLinks';
import { DetailSkeleton } from './DiscoverParts';
import { useAuth } from '../../features/auth/AuthContext';
import { waitingRoomLeadMs } from '../../features/concert/concertSale';
import { classificationText, primaryLabel } from '../../features/discovery/classification';
import { downloadIcs } from '../../features/event/calendar';
import { ageRatingLabelKey } from '../../features/event/eventContent';
import {
  canPurchase,
  clampQuantity,
  datePurchasePath,
  dateSaleState,
  mapsUrl,
  quantityLimit,
  type DateSaleState,
} from '../../features/event/eventDetail';
import { formatInZone, stateLabels, stateTones } from '../../features/event/eventFormat';
import { useDateInfos, useEventDetail, useTicketRows } from '../../features/event/useEventDetail';
import { useOrganization } from '../../features/organizations/OrganizationProvider';
import { lowestPrice } from '../../features/price/price';
import {
  DateCards,
  RelatedEvents,
  TicketList,
  TicketPanel,
  VenueMap,
  type PanelRole,
} from './EventDetailParts';
import './audience-discover.css';
import {
  Badge,
  Button,
  ButtonLink,
  BuyerState,
  Callout,
  PosterFallback,
  SectionHeading,
} from '../../components/audience';

export function EventDetailPage({ preview = false }: { preview?: boolean }) {
  const { eventId, id } = useParams();
  const organization = useOrganization();
  const organizationId = preview ? organization?.selected?.id : null;
  const key = eventId ?? id;
  return key ? (
    <EventDetailView key={JSON.stringify([key, organizationId])} id={key} preview={preview} />
  ) : null;
}

function EventDetailView({ id, preview }: { id: string; preview: boolean }) {
  const { t } = useTranslation('event-detail');
  const { user, loading: loadingUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const revision = preview && params.get('revision') === '1';
  const { source, error, retry } = useEventDetail(id, preview, revision);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState('');

  const dates = useMemo(() => source?.dates ?? [], [source]);
  const infos = useDateInfos(source, preview);

  const requested = params.get('performance');
  const selectedDate = useMemo(() => {
    const exact = dates.find((date) => date.id === requested);
    if (exact) return exact;
    const upcoming = dates.filter((date) => Date.parse(date.endsAt ?? date.startsAt) > now);
    return (
      upcoming.find((date) => canPurchase(dateSaleState(date, now, infos[date.id]?.soldOut))) ??
      upcoming[0] ??
      dates[0]
    );
  }, [dates, requested, now, infos]);

  const live = useTicketRows(source, selectedDate, preview);

  // Re-evaluate sale state at the next sale boundary.
  useEffect(() => {
    const next = dates
      .flatMap((date) => [
        Date.parse(date.saleStartAt) - waitingRoomLeadMs,
        Date.parse(date.saleStartAt),
        date.saleEndAt ? Date.parse(date.saleEndAt) : NaN,
      ])
      .filter((time) => time > now)
      .sort((a, b) => a - b)[0];
    if (!next) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(Math.max(0, next - Date.now()), 2_147_483_647),
    );
    return () => window.clearTimeout(timer);
  }, [dates, now]);

  const states = useMemo(() => {
    const result: Record<string, DateSaleState> = {};
    for (const date of dates) {
      const soldOut = date.id === selectedDate?.id ? live.soldOut : infos[date.id]?.soldOut;
      result[date.id] = dateSaleState(date, now, soldOut);
    }
    return result;
  }, [dates, now, infos, selectedDate, live.soldOut]);

  const select = useCallback(
    (dateId: string) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set('performance', dateId);
          next.delete('qty');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const limit = quantityLimit(
    selectedDate?.maxPerAccount ??
      (live.rows.length ? Math.max(...live.rows.map((row) => row.maxPerAccount ?? 0)) : null),
  );
  const quantity = clampQuantity(params.get('qty'), limit);
  const setQuantity = (value: number) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set('qty', String(clampQuantity(value, limit)));
        return next;
      },
      { replace: true },
    );

  const returnPath = preview ? '/organizer/events/' + encodeURIComponent(id) : '/events';
  if (error)
    return (
      <div className="dc-page evd-page">
        <BuyerState
          tone="error"
          headingLevel={1}
          title={t(error === 'unavailable' ? 'unavailableTitle' : 'loadFailedTitle')}
          actions={
            <>
              {error === 'temporary' ? (
                <Button variant="primary" onClick={retry}>
                  {t('event-detail:retry')}
                </Button>
              ) : null}
              <ButtonLink to={returnPath}>{t(preview ? 'backPreview' : 'back')}</ButtonLink>
            </>
          }
        >
          {t(error === 'unavailable' ? 'unavailableBody' : 'loadFailedBody')}
        </BuyerState>
      </div>
    );
  if (!source)
    return (
      <div className="dc-page evd-page">
        <DetailSkeleton label={t('event-detail:loading')} />
      </div>
    );

  const state: DateSaleState = selectedDate ? states[selectedDate.id] : 'closed';
  const role: PanelRole = loadingUser
    ? 'loading'
    : !user
      ? 'guest'
      : user.role === 'AUDIENCE'
        ? 'buyer'
        : 'staff';
  const prices = live.rows.filter((row) => row.available > 0).map((row) => row.price);
  const minPrice =
    lowestPrice(prices.length ? prices : selectedDate ? [infos[selectedDate.id]?.minPrice] : []) ??
    lowestPrice(live.rows.map((row) => row.price));
  const priceCurrency =
    live.rows.find((row) => row.currency)?.currency ??
    (selectedDate ? infos[selectedDate.id]?.currency : undefined);
  const eventUrl = window.location.origin + '/events/' + encodeURIComponent(id);
  const shareUrl =
    selectedDate && dates.length > 1
      ? eventUrl + '?performance=' + encodeURIComponent(selectedDate.id)
      : eventUrl;
  const nextDate = dates.find((date) => Date.parse(date.endsAt ?? date.startsAt) > now) ?? dates[0];
  const heroDate = selectedDate ?? nextDate;
  const purchasePath = selectedDate ? datePurchasePath(source.eventId, selectedDate) : '';

  async function share() {
    const data = { title: source!.title, url: shareUrl };
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setNotice(t('event-detail:linkCopied'));
    } catch (failure) {
      if (failure instanceof DOMException && failure.name === 'AbortError') return;
      setNotice(t('event-detail:copyFailed'));
    }
  }

  const segmentName = source.segment ? classificationText(source.segment, 'segment', t) : '';
  const eyebrow = [
    source.organizer,
    primaryLabel({ segment: source.segment, primaryGenre: source.primaryGenre }, t),
    ...source.genres.map((genre) => classificationText(genre, 'genre', t)),
  ].filter(Boolean);

  return (
    <div className="evd-page" data-preview={preview || undefined}>
      {preview ? (
        <div className="evd-preview-bar">
          <ButtonLink
            to={returnPath}
            variant="ghost"
            icon={<ArrowLeft size={17} aria-hidden="true" />}
          >
            {t('event-detail:backPreview')}
          </ButtonLink>
          <Callout
            tone="info"
            title={t(
              revision ? 'event-detail:previewRevisionBanner' : 'event-detail:previewBanner',
            )}
          />
        </div>
      ) : null}

      <header className="evd-band">
        <div className="evd-band-inner">
          {!preview ? (
            <nav className="evd-crumbs" aria-label={t('event-detail:breadcrumb')}>
              <ol>
                <li>
                  <Link to="/">{t('event-detail:breadcrumbHome')}</Link>
                </li>
                <li>
                  <Link
                    to={
                      source.segment
                        ? '/events?segment=' + encodeURIComponent(source.segment)
                        : '/events'
                    }
                  >
                    {segmentName || t('event-detail:breadcrumbEvents')}
                  </Link>
                </li>
                <li aria-current="page">{source.title}</li>
              </ol>
            </nav>
          ) : null}
          <div className="evd-hero">
            <div className="evd-poster">
              {source.posterUrl ? (
                <RemoteImage src={source.posterUrl} alt="" width={384} height={432} />
              ) : (
                <PosterFallback title={source.title} />
              )}
              <p className="evd-badges">
                <Badge tone={stateTones[state]}>
                  {state === 'upcoming' && heroDate
                    ? t('event-detail:state_upcoming', {
                        time: formatInZone(heroDate.saleStartAt, heroDate.timezone, 'full'),
                      })
                    : t(stateLabels[state])}
                </Badge>
              </p>
            </div>
            <div className="evd-hero-body">
              {eyebrow.length > 0 ? (
                <p className="evd-eyebrow">
                  {eyebrow.map((part, index) => (
                    <span key={index}>{part}</span>
                  ))}
                </p>
              ) : null}
              <h1>{source.title}</h1>
              {heroDate ? (
                <ul className="evd-facts">
                  <li>
                    <CalendarDays size={19} aria-hidden="true" />
                    <span>
                      <time dateTime={heroDate.startsAt}>
                        {formatInZone(heroDate.startsAt, heroDate.timezone, 'full')}
                      </time>
                      {heroDate.doorsOpenAt ? (
                        <small>
                          {t('event-detail:doors', {
                            time: formatInZone(heroDate.doorsOpenAt, heroDate.timezone, 'time'),
                          })}
                        </small>
                      ) : null}
                    </span>
                  </li>
                  <li>
                    <MapPin size={19} aria-hidden="true" />
                    <span>
                      {heroDate.venueName}
                      {heroDate.venueAddress ? <small>{heroDate.venueAddress}</small> : null}
                      <a
                        href={mapsUrl(heroDate.venueName, heroDate.venueAddress)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t('event-detail:viewMap')}
                      </a>
                    </span>
                  </li>
                </ul>
              ) : (
                <p className="evd-muted">{t('event-detail:dateTba')}</p>
              )}
              <div className="evd-actions">
                <Button onClick={() => void share()} icon={<Share2 size={17} aria-hidden="true" />}>
                  {t('event-detail:share')}
                </Button>
                {selectedDate ? (
                  <Button
                    icon={<CalendarPlus size={17} aria-hidden="true" />}
                    onClick={() =>
                      downloadIcs(
                        {
                          uid: selectedDate.id,
                          title: source.title,
                          startsAt: selectedDate.startsAt,
                          endsAt: selectedDate.endsAt,
                          location: [selectedDate.venueName, selectedDate.venueAddress]
                            .filter(Boolean)
                            .join(', '),
                          description: t('event-detail:calendarDescription', { url: shareUrl }),
                          url: shareUrl,
                        },
                        'ticketbox-event.ics',
                      )
                    }
                  >
                    {t('event-detail:addToCalendar')}
                  </Button>
                ) : null}
                <span className="evd-muted" role="status">
                  {notice}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="evd-content">
        <div className="evd-layout">
          <div className="evd-main">
            <section className="evd-section" aria-labelledby="evd-dates-title">
              <SectionHeading id="evd-dates-title" title={t('event-detail:datesTitle')} />
              <DateCards
                dates={dates}
                selectedId={selectedDate?.id}
                states={states}
                infos={infos}
                onSelect={select}
              />
            </section>

            {selectedDate ? (
              <section className="evd-section" aria-labelledby="evd-tickets-title">
                <SectionHeading id="evd-tickets-title" title={t('event-detail:ticketsTitle')} />
                <TicketList
                  rows={live.rows}
                  loading={live.loading}
                  failed={live.failed}
                  state={state}
                  onRetry={live.retry}
                />
              </section>
            ) : null}

            {selectedDate ? (
              <VenueMap key={selectedDate.id} date={selectedDate} svg={source.seatMapSvg} />
            ) : null}

            <div className="evd-about">
              <div className="evd-about-text">
                {source.description ? (
                  <section className="evd-block" aria-labelledby="evd-about-title">
                    <h2 id="evd-about-title">{t('event-detail:aboutTitle')}</h2>
                    <p className="evd-prose">{source.description}</p>
                  </section>
                ) : null}
                {source.artistBio ? (
                  <section className="evd-block" aria-labelledby="evd-artist-title">
                    <h2 id="evd-artist-title">{t('event-detail:artistTitle')}</h2>
                    <p className="evd-prose">{source.artistBio}</p>
                  </section>
                ) : null}
                {source.refundPolicy ? (
                  <section className="evd-block" aria-labelledby="evd-refund-title">
                    <h2 id="evd-refund-title">{t('event-detail:refundTitle')}</h2>
                    <p className="evd-prose">{source.refundPolicy}</p>
                  </section>
                ) : null}
              </div>

              {selectedDate ? (
                <section className="evd-block" aria-labelledby="evd-info-title">
                  <h2 id="evd-info-title">{t('event-detail:infoTitle')}</h2>
                  <dl className="evd-info">
                    {selectedDate.doorsOpenAt ? (
                      <div>
                        <dt>{t('event-detail:infoDoors')}</dt>
                        <dd>
                          {formatInZone(selectedDate.doorsOpenAt, selectedDate.timezone, 'time')}
                        </dd>
                      </div>
                    ) : null}
                    {selectedDate.spaceName ? (
                      <div>
                        <dt>{t('event-detail:infoSpace')}</dt>
                        <dd>{selectedDate.spaceName}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{t('event-detail:infoSaleStart')}</dt>
                      <dd>
                        {formatInZone(selectedDate.saleStartAt, selectedDate.timezone, 'full')}
                      </dd>
                    </div>
                    {selectedDate.saleEndAt ? (
                      <div>
                        <dt>{t('event-detail:infoSaleEnd')}</dt>
                        <dd>
                          {formatInZone(selectedDate.saleEndAt, selectedDate.timezone, 'full')}
                        </dd>
                      </div>
                    ) : null}
                    {selectedDate.maxPerAccount ? (
                      <div>
                        <dt>{t('event-detail:infoLimit')}</dt>
                        <dd>
                          {t('event-detail:infoLimitValue', { count: selectedDate.maxPerAccount })}
                        </dd>
                      </div>
                    ) : null}
                    {source.ageRating ? (
                      <div>
                        <dt>{t('event-detail:infoAge')}</dt>
                        <dd>{t(ageRatingLabelKey(source.ageRating))}</dd>
                      </div>
                    ) : null}
                    {source.organizer ? (
                      <div>
                        <dt>{t('event-detail:infoOrganizer')}</dt>
                        <dd>{source.organizer}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {!preview ? <BuyerInformationLinks /> : null}
                </section>
              ) : null}
            </div>
          </div>

          <TicketPanel
            date={selectedDate}
            state={state}
            minPrice={minPrice}
            currency={priceCurrency}
            role={role}
            preview={preview}
            quantity={quantity}
            limit={limit}
            onQuantity={setQuantity}
            purchasePath={purchasePath}
          />
        </div>

        {!preview ? (
          <RelatedEvents
            excludeIds={[
              id,
              ...(source.eventId ? [source.eventId] : []),
              ...dates.map((date) => date.id),
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}
