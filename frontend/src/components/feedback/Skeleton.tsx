import { useTranslation } from 'react-i18next';
import './skeleton.css';

/** Placeholder event cards with one status message for assistive technology. */
export function CardGridSkeleton({ count = 4, label }: { count?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="tb-skeleton-region" role="status">
      <span className="sr-only">{label ?? t('shared:skeleton_loading')}</span>
      <div className="tb-skeleton-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div className="tb-skeleton-card" key={index}>
            <span className="tb-skeleton-block tb-skeleton-media" />
            <span className="tb-skeleton-block tb-skeleton-line" />
            <span className="tb-skeleton-block tb-skeleton-line is-short" />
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
    <div className="tb-skeleton-region tb-skeleton-detail" role="status">
      <span className="sr-only">{label ?? t('shared:skeleton_loading')}</span>
      <div aria-hidden="true">
        <span className="tb-skeleton-block tb-skeleton-title" />
        <span className="tb-skeleton-block tb-skeleton-line" />
        <span className="tb-skeleton-block tb-skeleton-line is-short" />
        <div className="tb-skeleton-rows">
          {Array.from({ length: rows }, (_, index) => (
            <span className="tb-skeleton-block tb-skeleton-row" key={index} />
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
    <div className="tb-skeleton-region tb-skeleton-panel" role="status">
      <span className="sr-only">{label ?? t('shared:skeleton_loading')}</span>
      <div className="tb-skeleton-rows" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <span className="tb-skeleton-block tb-skeleton-row" key={index} />
        ))}
      </div>
    </div>
  );
}
