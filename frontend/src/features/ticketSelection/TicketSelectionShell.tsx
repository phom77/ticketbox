import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/audience';
import { BookingHeader } from '../../pages/customer/BookingHeader';
import './TicketSelection.css';

/** The shared frame of the unified Choose tickets page. */
export function TicketSelectionShell({
  eventTitle,
  subtitle,
  timer,
  backLabel,
  onBack,
  backDisabled,
  toolbar,
  map,
  list,
  summary,
  banner,
  defaultTab = 'map',
}: {
  eventTitle: string;
  subtitle?: ReactNode;
  /** The one hold deadline, shown in the sticky header. */
  timer?: ReactNode;
  backLabel: string;
  onBack: () => void;
  backDisabled?: boolean;
  toolbar?: ReactNode;
  map: ReactNode;
  list: ReactNode;
  summary: ReactNode;
  banner?: ReactNode;
  defaultTab?: 'map' | 'list';
}) {
  const { t } = useTranslation('customer');
  const [chosenTab, setTab] = useState<'map' | 'list' | null>(null);
  const tab = chosenTab ?? defaultTab;
  const page = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  // The map pane sticks just below the sticky context bar, whatever its height.
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const publish = () =>
      page.current?.style.setProperty('--ts-bar-height', `${element.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(publish);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="ts-page" data-has-action-bar data-tab={tab} ref={page}>
      <div ref={bar}>
        <BookingHeader
          sticky
          showPoster={false}
          titleAs="p"
          title={eventTitle}
          meta={subtitle}
          step="tickets"
          timer={timer}
          back={
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowLeft size={18} aria-hidden="true" />}
              disabled={backDisabled}
              onClick={onBack}
            >
              {backLabel}
            </Button>
          }
        />
      </div>
      <h1 className="ts-title">{t('customer:ticketSelection_title')}</h1>
      {banner}
      {toolbar}
      <div className="ts-tabs" role="tablist" aria-label={t('customer:ticketSelection_views')}>
        {(['map', 'list'] as const).map((name) => (
          <button
            key={name}
            id={'ts-tab-' + name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            aria-controls={'ts-panel-' + name}
            tabIndex={tab === name ? 0 : -1}
            onClick={() => setTab(name)}
            onKeyDown={(event) => {
              const next =
                event.key === 'ArrowRight' || event.key === 'End'
                  ? 'list'
                  : event.key === 'ArrowLeft' || event.key === 'Home'
                    ? 'map'
                    : null;
              if (!next) return;
              event.preventDefault();
              setTab(next);
              document.getElementById('ts-tab-' + next)?.focus();
            }}
          >
            {t(name === 'map' ? 'ticketSelection_tabMap' : 'ticketSelection_tabList')}
          </button>
        ))}
      </div>
      <div className="ts-layout">
        <section
          id="ts-panel-map"
          className="ts-pane ts-map-pane ts-card"
          aria-label={t('customer:ticketSelection_tabMap')}
        >
          {map}
        </section>
        <section
          id="ts-panel-list"
          className="ts-pane ts-list-pane ts-card"
          aria-label={t('customer:ticketSelection_tabList')}
        >
          {list}
        </section>
        {summary}
      </div>
    </div>
  );
}
