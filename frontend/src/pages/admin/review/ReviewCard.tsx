import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { formatAge } from '../queueAge';

/** One queued submission: who and when, labeled sections, and the decision bar at the bottom. */
export function ReviewCard({
  title,
  organization,
  waitingSince,
  previewTo,
  previewLabel,
  badge,
  children,
  footer,
}: {
  title: string;
  organization?: string;
  waitingSince?: string | null;
  previewTo: string;
  previewLabel?: string;
  badge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation('admin-events');
  const headingId = useId();
  return (
    <article className="review-card" aria-labelledby={headingId}>
      <header className="review-card-header">
        <div>
          <h3 id={headingId}>{title}</h3>
          <p className="adm-muted">
            {organization ?? t('admin-events:review_noOrganization')}
            {waitingSince ? (
              <>
                {' · '}
                <time dateTime={waitingSince} title={formatAdminDateTime(waitingSince)}>
                  {t('admin-events:review_waited', { age: formatAge(waitingSince) })}
                </time>
              </>
            ) : null}
          </p>
        </div>
        <div className="review-card-actions">
          {badge}
          <Link className="admin-secondary-action ops-compact" to={previewTo}>
            {previewLabel ?? t('admin-events:review_preview')}
          </Link>
        </div>
      </header>
      {children}
      {footer}
    </article>
  );
}

export function ReviewSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="review-section" aria-labelledby={id}>
      <h4 id={id}>{title}</h4>
      {children}
    </section>
  );
}

export type DecisionAction = 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' | 'HOLD';

/** Approve, request changes or reject. The last two need a reason that the organizer will read. */
export function DecisionBar({
  approveLabel,
  mode = 'decide',
  busy,
  error,
  onDecide,
}: {
  approveLabel: string;
  /** "hold" offers only the hold action, for releases that are already scheduled. */
  mode?: 'decide' | 'hold';
  busy: boolean;
  error?: string;
  onDecide: (action: DecisionAction, reason: string) => void;
}) {
  const { t } = useTranslation('admin-events');
  const [reason, setReason] = useState('');
  const fieldId = useId();
  const hint = useId();
  const needsReason = !reason.trim();
  return (
    <div className="review-decision">
      <div className="admin-field">
        <label htmlFor={fieldId}>{t('admin-events:review_reason')}</label>
        <textarea
          id={fieldId}
          aria-describedby={hint}
          value={reason}
          maxLength={1000}
          rows={2}
          onChange={(event) => setReason(event.target.value)}
        />
        <small id={hint} className="adm-muted">
          {t(mode === 'hold' ? 'review_reasonHintHold' : 'review_reasonHint')}
        </small>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      <div className="review-decision-buttons">
        {mode === 'decide' ? (
          <>
            <button
              type="button"
              className="admin-primary-action"
              disabled={busy}
              onClick={() => onDecide('APPROVE', reason)}
            >
              {approveLabel}
            </button>
            <button
              type="button"
              className="admin-secondary-action"
              disabled={busy || needsReason}
              onClick={() => onDecide('REQUEST_CHANGES', reason)}
            >
              {t('admin-events:review_requestChanges')}
            </button>
            <button
              type="button"
              className="admin-danger-action"
              disabled={busy || needsReason}
              onClick={() => onDecide('REJECT', reason)}
            >
              {t('admin-events:review_reject')}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="admin-secondary-action"
            disabled={busy || needsReason}
            onClick={() => onDecide('HOLD', reason)}
          >
            {t('admin-events:review_hold')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Previous and next for a client-paged list of cards. */
export function QueuePager({
  page,
  size,
  total,
  onPage,
}: {
  page: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation('admin-ui');
  if (total <= size) return null;
  const pages = Math.ceil(total / size);
  return (
    <nav className="adm-pagination" aria-label={t('admin-ui:table_pagination')}>
      <span>
        {t('admin-ui:table_range', {
          from: page * size + 1,
          to: Math.min(total, (page + 1) * size),
          total,
        })}
      </span>
      <div>
        <button
          type="button"
          className="admin-secondary-action ops-compact"
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
        >
          {t('admin-ui:table_previous')}
        </button>
        <button
          type="button"
          className="admin-secondary-action ops-compact"
          disabled={page >= pages - 1}
          onClick={() => onPage(page + 1)}
        >
          {t('admin-ui:table_next')}
        </button>
      </div>
    </nav>
  );
}
