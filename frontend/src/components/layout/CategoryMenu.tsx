import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDiscoveryEvents } from '../../api/performances';
import {
  classificationText,
  segmentGenres,
  segmentLabelKey,
} from '../../features/discovery/classification';
import { useClassifications } from '../../features/discovery/useClassifications';
import { useDiscoveryFacets } from '../../features/discovery/useDiscoveryFacets';
import { ButtonLink } from '../audience';
import { RemoteImage } from '../RemoteImage';
import './CategoryMenu.css';

const categoryPanelId = (segment: string) => `public-category-${segment}`;

const posterCache = new Map<string, Promise<Map<string, string>>>();

/** The poster of the first upcoming event of each genre in a segment, from one discovery page. */
function loadGenrePosters(segment: string, signal: AbortSignal) {
  let request = posterCache.get(segment);
  if (!request) {
    request = getDiscoveryEvents(new URLSearchParams({ segment }).toString(), 0, signal)
      .then((page) => {
        const posters = new Map<string, string>();
        for (const event of page.content) {
          if (event.primaryGenre && event.posterUrl && !posters.has(event.primaryGenre)) {
            posters.set(event.primaryGenre, event.posterUrl);
          }
        }
        return posters;
      })
      .catch(() => {
        posterCache.delete(segment);
        return new Map<string, string>();
      });
    posterCache.set(segment, request);
  }
  return request;
}

const catalogueLink = (segment: string, genre?: string) => {
  const params = new URLSearchParams({ segment });
  if (genre) params.set('genre', genre);
  return { pathname: '/events', search: params.toString() };
};

/** The header category links: "All events" is a plain link, each category opens its panel. */
export function CategoryNav({
  segments,
  openId,
  activeSegment,
  allActive,
  onToggle,
  onOpenPanel,
}: {
  segments: string[];
  openId: string | null;
  activeSegment: string | null;
  allActive: boolean;
  onToggle: (id: string, button: HTMLButtonElement) => void;
  onOpenPanel: (id: string) => void;
}) {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);

  function keyDown(event: KeyboardEvent<HTMLUListElement>) {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[data-nav-item]') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    } else if (event.key === 'ArrowDown' && items[index] instanceof HTMLButtonElement) {
      event.preventDefault();
      const id = items[index].dataset.segment;
      if (id) onOpenPanel(id);
    } else if (event.key === 'Tab' && !event.shiftKey && openId) {
      const panel = document.getElementById(categoryPanelId(openId));
      const target = panel?.querySelector<HTMLElement>('a');
      if (target && items[index].dataset.segment === openId) {
        event.preventDefault();
        target.focus();
      }
    }
  }

  return (
    <nav className="public-browse" aria-label={t('shared:browse_label')}>
      <ul ref={list} onKeyDown={keyDown}>
        <li>
          <Link to="/events" data-nav-item aria-current={allActive ? 'page' : undefined}>
            {t('shared:browse_allEvents')}
          </Link>
        </li>
        {segments.map((id) => {
          const open = openId === id;
          return (
            <li key={id}>
              <button
                type="button"
                data-nav-item
                data-segment={id}
                className="public-category-trigger"
                aria-expanded={open}
                aria-controls={open ? categoryPanelId(id) : undefined}
                aria-current={activeSegment === id ? 'true' : undefined}
                onClick={(event) => onToggle(id, event.currentTarget)}
              >
                {t(segmentLabelKey(id))}
                <ChevronDown size={16} aria-hidden="true" data-open={open} />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The dark panel under the cobalt bar: popular genres as picture tiles, every genre as a list, and See all. */
export function CategoryPanel({
  segment,
  onNavigate,
  triggerRef,
  focusFirst,
}: {
  segment: string;
  onNavigate: () => void;
  triggerRef: RefObject<HTMLButtonElement | undefined>;
  focusFirst: boolean;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const segments = useClassifications();
  const facets = useDiscoveryFacets(segment);
  const [posters, setPosters] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const controller = new AbortController();
    void loadGenrePosters(segment, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPosters(value);
    });
    return () => controller.abort();
  }, [segment]);

  useEffect(() => {
    if (focusFirst) root.current?.querySelector<HTMLElement>('a')?.focus();
  }, [focusFirst]);

  const name = t(segmentLabelKey(segment));
  const genres = useMemo(() => {
    const entry = segments.find((value) => value.id === segment);
    const own = entry ? segmentGenres(entry) : [];
    // Only genres with upcoming events once Catalog has answered; the whole list while it has not.
    const counted = new Set(facets.genres.filter((g) => g.segmentId === segment).map((g) => g.id));
    return counted.size > 0 ? own.filter((genre) => counted.has(genre.id)) : own;
  }, [segments, facets, segment]);
  const popular = genres.filter((genre) => genre.popular).slice(0, 6);
  const tiles = popular.length > 0 ? popular : genres.slice(0, 6);
  const label = (id: string) => classificationText(id, 'genre', t);

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const links = [...(root.current?.querySelectorAll<HTMLElement>('a') ?? [])];
    const index = links.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      links[(Math.max(index, 0) + step + links.length) % links.length]?.focus();
    } else if (event.key === 'Tab' && event.shiftKey && index === 0) {
      event.preventDefault();
      triggerRef.current?.focus();
    }
  }

  return (
    <div
      ref={root}
      id={categoryPanelId(segment)}
      className="aud-mega"
      role="region"
      aria-label={t('shared:megaMenu_label', { segment: name })}
      onKeyDown={keyDown}
    >
      <div className="aud-mega-inner">
        <section
          className="aud-mega-popular"
          aria-labelledby={`${categoryPanelId(segment)}-popular`}
        >
          <h2 id={`${categoryPanelId(segment)}-popular`} className="aud-mega-heading">
            {t('shared:megaMenu_popular')}
          </h2>
          {tiles.length > 0 ? (
            <ul className="aud-mega-tiles">
              {tiles.map((genre) => (
                <li key={genre.id}>
                  <Link
                    className="aud-mega-tile"
                    data-poster={posters.has(genre.id) ? 'true' : 'false'}
                    to={catalogueLink(segment, genre.id)}
                    onClick={onNavigate}
                  >
                    {posters.get(genre.id) ? (
                      <RemoteImage src={posters.get(genre.id) as string} alt="" loading="lazy" />
                    ) : null}
                    <span>{label(genre.id)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <ButtonLink
            variant="primary"
            to={catalogueLink(segment)}
            onClick={onNavigate}
            className="aud-mega-see-all"
          >
            {t('shared:megaMenu_seeAll', { segment: name })}
          </ButtonLink>
        </section>
        <section className="aud-mega-more" aria-labelledby={`${categoryPanelId(segment)}-more`}>
          <h2 id={`${categoryPanelId(segment)}-more`} className="aud-mega-heading">
            {t('shared:megaMenu_discoverMore')}
          </h2>
          <ul className="aud-mega-list">
            <li>
              <Link to={catalogueLink(segment)} onClick={onNavigate}>
                {t('shared:megaMenu_all', { segment: name })}
              </Link>
            </li>
            {genres.map((genre) => (
              <li key={genre.id}>
                <Link to={catalogueLink(segment, genre.id)} onClick={onNavigate}>
                  {label(genre.id)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
