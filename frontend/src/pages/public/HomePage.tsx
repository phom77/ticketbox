import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { RemoteImage } from '../../components/RemoteImage';
import {
  Button,
  ButtonLink,
  BuyerState,
  EventCard,
  SectionHeading,
  SegmentedControl,
} from '../../components/audience';
import { eventCard, homeRows } from '../../features/discovery/cards';
import { catalogueKeys, type DiscoveryConcert } from '../../features/discovery/filters';
import { useDiscoveryCatalog } from '../../features/discovery/useDiscoveryCatalog';
import { EventGridSkeleton, HighlightCard } from './DiscoverParts';
import './audience-discover.css';

export function HomePage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (catalogueKeys.some((key) => params.get(key))) {
    return (
      <Navigate
        replace
        to={{ pathname: '/events', search: location.search, hash: location.hash }}
      />
    );
  }
  return <DiscoveryHome />;
}

const noop = () => undefined;
type Group = 'all' | 'on-sale' | 'upcoming' | 'sold-out';

function DiscoveryHome() {
  const { t } = useTranslation('public');
  const [now, setNow] = useState(Date.now);
  const [group, setGroup] = useState<Group>('all');
  const { catalog, loadingFirst, failedPage, retry } = useDiscoveryCatalog('', 1, undefined, noop);
  const rows = useMemo(() => homeRows(catalog.concerts, now), [catalog.concerts, now]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // The first highlight's poster backs the banner; the next four are the 2 x 2 tiles beside it.
  const [lead, ...others] = rows.highlights;
  const tiles = others.slice(0, 4);
  const empty = !loadingFirst && failedPage === null && catalog.concerts.length === 0;

  const sections: Array<{
    key: Exclude<Group, 'all'> | 'week';
    title: string;
    concerts: DiscoveryConcert[];
    to: string;
    badges?: boolean;
    limit: number;
  }> = [
    {
      key: 'on-sale',
      title: t('public:discovery_onSaleNow'),
      concerts: rows.onSale,
      to: '/events?status=on-sale',
      limit: 4,
    },
    {
      key: 'upcoming',
      title: t('public:discovery_comingSoon'),
      concerts: rows.comingSoon,
      to: '/events?status=upcoming',
      limit: 4,
    },
    {
      key: 'week',
      title: t('public:discovery_thisWeek'),
      concerts: rows.thisWeek,
      to: '/events',
      badges: true,
      limit: 3,
    },
    {
      key: 'sold-out',
      title: t('discover:home_soldOutRow'),
      concerts: rows.soldOut,
      to: '/events?status=sold-out',
      limit: 4,
    },
  ];
  const shown = sections.filter(
    (section) => section.concerts.length > 0 && (group === 'all' || section.key === group),
  );

  return (
    <>
      <section className="ad-hero" aria-labelledby="discovery-title">
        <div className="ad-hero-inner">
          <Link
            className="ad-hero-lead"
            to="/events"
            data-image={lead?.posterUrl ? 'true' : undefined}
          >
            {lead?.posterUrl ? (
              <RemoteImage src={lead.posterUrl} alt="" width={960} height={540} loading="eager" />
            ) : null}
            <span className="ad-hero-lead-text">
              <span className="ad-eyebrow">{t('discover:home_eyebrow')}</span>
              <h1 id="discovery-title">{t('public:discovery_title')}</h1>
              <span className="ad-hero-rule" aria-hidden="true" />
              <span className="ad-hero-cta">
                {t('public:discovery_browseAll')} <ArrowRight size={18} aria-hidden="true" />
              </span>
            </span>
          </Link>
          {tiles.length > 0 ? (
            <ul className="ad-hero-tiles" aria-label={t('public:discovery_highlights')}>
              {tiles.map((concert) => (
                <li key={concert.id}>
                  <HighlightCard concert={concert} now={now} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <div className="dc-page ad-home">
        {loadingFirst ? (
          <EventGridSkeleton count={4} label={t('public:discovery_loading')} />
        ) : null}
        {failedPage !== null ? (
          <BuyerState
            tone="error"
            actions={<Button onClick={retry}>{t('public:discovery_tryAgain')}</Button>}
          >
            {t('public:discovery_loadError')}
          </BuyerState>
        ) : null}
        {empty ? (
          <BuyerState tone="empty" headingLevel={2} title={t('public:discovery_noEvents')}>
            {t('public:discovery_returnLater')}
          </BuyerState>
        ) : null}

        {catalog.concerts.length > 0 ? (
          <>
            <SegmentedControl<Group>
              label={t('discover:home_statusTabs')}
              value={group}
              onChange={setGroup}
              options={[
                { value: 'all', label: t('discover:home_tabAll') },
                { value: 'on-sale', label: t('public:discovery_onSale') },
                { value: 'upcoming', label: t('public:discovery_comingSoon') },
                { value: 'sold-out', label: t('public:discovery_soldOut') },
              ]}
            />

            {shown.length === 0 ? (
              <BuyerState
                tone="empty"
                headingLevel={2}
                title={t('discover:home_emptyGroup')}
                actions={
                  <Button onClick={() => setGroup('all')}>{t('discover:home_tabAll')}</Button>
                }
              >
                {t('discover:home_emptyGroupHint')}
              </BuyerState>
            ) : null}

            {shown.map((section) => (
              <section
                key={section.key}
                className="ad-row"
                aria-labelledby={`home-row-${section.key}`}
              >
                <SectionHeading
                  id={`home-row-${section.key}`}
                  title={section.title}
                  action={
                    <ButtonLink
                      to={section.to}
                      variant="secondary"
                      aria-label={t('discover:home_seeAllIn', { title: section.title })}
                    >
                      {t('public:discovery_seeAll')}
                    </ButtonLink>
                  }
                />
                <div className="ad-grid" data-columns={section.key === 'week' ? '3' : undefined}>
                  {section.concerts
                    .slice(0, group === 'all' ? section.limit : 12)
                    .map((concert) => (
                      <EventCard
                        key={concert.id}
                        event={eventCard(concert, now, section.badges)}
                        action={t('public:discovery_findTickets')}
                        linkId={`home-event-${concert.id}`}
                      />
                    ))}
                </div>
              </section>
            ))}
          </>
        ) : null}
      </div>
    </>
  );
}
