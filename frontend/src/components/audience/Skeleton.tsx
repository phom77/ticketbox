import { useTranslation } from 'react-i18next';
import './skeleton.css';

/** Placeholder event cards with one status message for assistive technology. */
export function CardGridSkeleton({ count = 4, label }: { count?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="aud-skeleton-region" role="status">
      <span className="sr-only">{label ?? t('shared:skeleton_loading')}</span>
      <div className="aud-skeleton-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div className="aud-skeleton-card" key={index}>
            <span className="aud-skeleton-block aud-skeleton-media" />
            <span className="aud-skeleton-block aud-skeleton-line" />
            <span className="aud-skeleton-block aud-skeleton-line is-short" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Placeholder for an event detail page: title, summary and a list of rows. */
export function DetailSkeleton({ rows = 3, label }: { rows?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="aud-skeleton-region aud-skeleton-detail" role="status">
      <span className="sr-only">{label ?? t('shared:skeleton_loading')}</span>
      <div aria-hidden="true">
        <span className="aud-skeleton-block aud-skeleton-title" />
        <span className="aud-skeleton-block aud-skeleton-line" />
        <span className="aud-skeleton-block aud-skeleton-line is-short" />
        <div className="aud-skeleton-rows">
          {Array.from({ length: rows }, (_, index) => (
            <span className="aud-skeleton-block aud-skeleton-row" key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Placeholder for a purchase panel such as a section list or order summary. */
export function PanelSkeleton({ rows = 4, label }: { rows?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="aud-skeleton-region aud-skeleton-panel" role="status">
      <span className="sr-only">{label ?? t('shared:skeleton_loading')}</span>
      <div className="aud-skeleton-rows" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <span className="aud-skeleton-block aud-skeleton-row" key={index} />
        ))}
      </div>
    </div>
  );
}
