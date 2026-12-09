import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {
  Button,
  ButtonLink,
  BuyerState,
  EventCard,
  SegmentedControl,
} from '../../components/audience';
import { eventCard, homeRows } from '../../features/discovery/cards';
import { catalogueKeys, type DiscoveryConcert } from '../../features/discovery/filters';
import { useDiscoveryCatalog } from '../../features/discovery/useDiscoveryCatalog';
import { EventGridSkeleton, HighlightCard } from './DiscoverParts';
import './discover.css';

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

  const [lead, ...others] = rows.highlights;
  // Four tiles make a 2 x 2 block beside the lead; fewer stack in one column.
  const tiles = others.length >= 4 ? others.slice(0, 4) : others.slice(0, 2);
  const empty = !loadingFirst && failedPage === null && catalog.concerts.length === 0;

  const sections: Array<{
    key: Exclude<Group, 'all'> | 'week';
    title: string;
    concerts: DiscoveryConcert[];
    to: string;
    badges?: boolean;
  }> = [
    {
      key: 'week',
      title: t('public:discovery_thisWeek'),
      concerts: rows.thisWeek,
      to: '/events',
      badges: true,
    },
    {
      key: 'on-sale',
      title: t('public:discovery_onSaleNow'),
      concerts: rows.onSale,
      to: '/events?status=on-sale',
    },
    {
      key: 'upcoming',
      title: t('public:discovery_comingSoon'),
      concerts: rows.comingSoon,
      to: '/events?status=upcoming',
    },
    {
      key: 'sold-out',
      title: t('discover:home_soldOutRow'),
      concerts: rows.soldOut,
      to: '/events?status=sold-out',
    },
  ];
  const shown = sections.filter(
    (section) => section.concerts.length > 0 && (group === 'all' || section.key === group),
  );

  return (
    <div className="dc-page dc-wide">
      <header className="dc-hero">
        <h1 id="discovery-title">{t('public:discovery_title')}</h1>
        <p>{t('public:discovery_subtitle')}</p>
        <ButtonLink
          to="/events"
          variant="primary"
          iconEnd={<ArrowRight size={18} aria-hidden="true" />}
        >
          {t('public:discovery_browseAll')}
        </ButtonLink>
      </header>

      {loadingFirst ? <EventGridSkeleton count={4} label={t('public:discovery_loading')} /> : null}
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

      {lead ? (
        <section
          className="dc-highlights"
          data-tiles={tiles.length}
          aria-label={t('public:discovery_highlights')}
        >
          <HighlightCard concert={lead} now={now} large />
          {tiles.map((concert) => (
            <HighlightCard key={concert.id} concert={concert} now={now} large={false} />
          ))}
        </section>
      ) : null}

      {catalog.concerts.length > 0 ? (
        <>
          <div className="dc-tabs">
            <SegmentedControl<Group>
              label={t('discover:home_statusTabs')}
              appearance="chips"
              value={group}
              onChange={setGroup}
              options={[
                { value: 'all', label: t('discover:home_tabAll') },
                {
                  value: 'on-sale',
                  label: t('public:discovery_onSale'),
                  count: rows.onSale.length,
                },
                {
                  value: 'upcoming',
                  label: t('public:discovery_comingSoon'),
                  count: rows.comingSoon.length,
                },
                {
                  value: 'sold-out',
                  label: t('public:discovery_soldOut'),
                  count: rows.soldOut.length,
                },
              ]}
            />
          </div>

          {shown.length === 0 ? (
            <BuyerState
              tone="empty"
              headingLevel={2}
              title={t('discover:home_emptyGroup')}
              actions={<Button onClick={() => setGroup('all')}>{t('discover:home_tabAll')}</Button>}
            >
              {t('discover:home_emptyGroupHint')}
            </BuyerState>
          ) : null}

          {shown.map((section) => (
            <section
              key={section.key}
              className="dc-row"
              aria-labelledby={`home-row-${section.key}`}
            >
              <div className="dc-row-head">
                <h2 id={`home-row-${section.key}`}>{section.title}</h2>
                <Link
                  className="dc-link"
                  to={section.to}
                  aria-label={t('discover:home_seeAllIn', { title: section.title })}
                >
                  {t('public:discovery_seeAll')}
                </Link>
              </div>
              <div className="dc-grid" data-scroll="true">
                {section.concerts.slice(0, group === 'all' ? 4 : 12).map((concert) => (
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
  );
}
