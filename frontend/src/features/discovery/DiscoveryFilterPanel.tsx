import { useEffect, useId, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/audience';
import type { DiscoveryFacets } from '../../api/performances';
import { dateOptions, priceOptions, statusOptions, type DiscoveryFilters } from './filters';
import {
  classificationSegments,
  classificationText,
  segmentGenres,
  segmentOfGenre,
  segmentIds,
} from './classification';

function withCurrent(values: string[], current: string) {
  return current && !values.includes(current) ? [current, ...values] : values;
}

/**
 * Sticky filter bar. Changes apply immediately; below 760px the same fields open as a bottom sheet.
 */
export function DiscoveryFilterPanel({
  filters,
  facets,
  count,
  onApply,
}: {
  filters: DiscoveryFilters;
  facets: DiscoveryFacets;
  count: number;
  onApply: (filters: Partial<DiscoveryFilters>) => void;
}) {
  const { t } = useTranslation('public');
  const sheetId = useId();
  const [open, setOpen] = useState(false);
  const [pickingDates, setPickingDates] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const showDates = filters.date === 'custom' || pickingDates;

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);

  function chooseDate(value: DiscoveryFilters['date']) {
    setPickingDates(value === 'custom');
    if (value === 'custom') return;
    onApply({ date: value, from: '', to: '' });
  }

  function changeRange(next: { from?: string; to?: string }) {
    const from = next.from ?? filters.from;
    const to = next.to ?? filters.to;
    onApply({ date: from || to ? 'custom' : '', from, to });
    if (!from && !to) setPickingDates(false);
  }

  const change = (name: 'city' | 'segment' | 'genre' | 'price' | 'status', value: string) => {
    // A genre belongs to one segment, so changing the segment drops a genre outside it.
    if (name === 'segment') {
      onApply({
        segment: value,
        genre: value && segmentOfGenre(filters.genre) !== value ? '' : filters.genre,
      });
    } else onApply({ [name]: value });
  };
  // One choice among a short list, drawn as the mockup's radio list.
  const radios = (
    name: 'city' | 'price' | 'status',
    legend: string,
    anyLabel: string,
    options: Array<[string, string]>,
  ) => (
    <fieldset className="dc-filter-group" data-filter={name}>
      <legend>{legend}</legend>
      {[['', anyLabel] as [string, string], ...options].map(([value, label]) => (
        <label className="dc-radio" key={value || 'any'}>
          <input
            type="radio"
            name={name}
            value={value}
            checked={filters[name] === value}
            onChange={() => change(name, value)}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
  const segmentSelect = (
    <label className="dc-filter-group" data-filter="segment">
      <span className="dc-filter-title">{t('public:discovery_segment')}</span>
      <select
        name="segment"
        value={filters.segment}
        onChange={(event) => change('segment', event.target.value)}
      >
        <option value="">{t('public:discovery_anySegment')}</option>
        {segmentIds.map((id) => (
          <option key={id} value={id}>
            {classificationText(id, 'segment', t)}
          </option>
        ))}
      </select>
    </label>
  );
  const text = (id: string, kind: 'segment' | 'genre') => classificationText(id, kind, t);
  // Genres that have upcoming events (within the chosen segment, primary or tag, so cross-segment tags are offered).
  // While the counts are not known, the whole list, or the chosen segment's own genres.
  const withEvents = new Set(facets.genres.map((genre) => genre.id));
  const genreOptions = (
    filters.segment && withEvents.size === 0
      ? classificationSegments.filter((segment) => segment.id === filters.segment)
      : classificationSegments
  )
    .flatMap((segment) => segmentGenres(segment))
    .filter(
      (genre) => withEvents.size === 0 || withEvents.has(genre.id) || genre.id === filters.genre,
    )
    .map((genre) => [genre.id, text(genre.id, 'genre')] as [string, string]);
  const active = ['date', 'status', 'city', 'segment', 'genre', 'price'].filter(
    (key) => filters[key as keyof DiscoveryFilters],
  ).length;

  return (
    <div className="dc-filters" data-open={open ? 'true' : undefined}>
      <Button
        ref={trigger}
        className="dc-filters-trigger"
        aria-expanded={open}
        aria-controls={sheetId}
        icon={<SlidersHorizontal size={18} aria-hidden="true" />}
        onClick={() => setOpen((value) => !value)}
      >
        {t('public:discovery_filters')}
        {active > 0 ? <span className="dc-filters-count">{active}</span> : null}
      </Button>
      <div className="dc-filters-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
      <div
        id={sheetId}
        className="dc-filters-sheet"
        role={open ? 'dialog' : undefined}
        aria-label={t('public:discovery_filters')}
      >
        <div className="dc-filters-head">
          <strong>{t('public:discovery_filters')}</strong>
          <button
            type="button"
            className="dc-filters-close"
            aria-label={t('public:discovery_closeFilters')}
            onClick={() => {
              setOpen(false);
              trigger.current?.focus();
            }}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <form className="dc-filter-fields" onSubmit={(event) => event.preventDefault()}>
          {segmentSelect}
          <fieldset className="dc-filter-group" data-filter="genre">
            <legend>{t('public:discovery_genre')}</legend>
            <div className="dc-genre-chips">
              {genreOptions.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filters.genre === value}
                  onClick={() => change('genre', filters.genre === value ? '' : value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          {radios(
            'status',
            t('public:discovery_saleStatus'),
            t('public:discovery_anyStatus'),
            Object.entries(statusOptions)
              .filter(([value]) => value)
              .map(([value, label]) => [value, t(label)]),
          )}
          {radios(
            'city',
            t('public:discovery_city'),
            t('public:discovery_anyCity'),
            withCurrent(facets.cities, filters.city).map((value) => [value, value]),
          )}
          {radios(
            'price',
            t('public:discovery_price'),
            t('public:discovery_anyPrice'),
            Object.entries(priceOptions)
              .filter(([value]) => value)
              .map(([value, label]) => [value, t(label)]),
          )}
          <fieldset className="dc-filter-group" data-filter="date">
            <legend>{t('public:discovery_eventDate')}</legend>
            {Object.entries(dateOptions).map(([value, label]) => {
              const checked = value === 'custom' ? showDates : !showDates && filters.date === value;
              return (
                <label className="dc-radio" key={value || 'any'}>
                  <input
                    type="radio"
                    name="date"
                    value={value}
                    checked={checked}
                    onChange={() => chooseDate(value as DiscoveryFilters['date'])}
                  />
                  <span>{t(label)}</span>
                </label>
              );
            })}
            {showDates ? (
              <div className="dc-date-range">
                <label>
                  <span>{t('public:discovery_startDate')}</span>
                  <input
                    type="date"
                    name="from"
                    value={filters.from}
                    max={filters.to || undefined}
                    onChange={(event) => changeRange({ from: event.target.value })}
                  />
                </label>
                <label>
                  <span>{t('public:discovery_endDate')}</span>
                  <input
                    type="date"
                    name="to"
                    value={filters.to}
                    min={filters.from || undefined}
                    onChange={(event) => changeRange({ to: event.target.value })}
                  />
                </label>
              </div>
            ) : null}
          </fieldset>
        </form>
        <Button
          variant="primary"
          className="dc-filters-done"
          onClick={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        >
          {t('public:discovery_showResults', { count })}
        </Button>
      </div>
    </div>
  );
}
