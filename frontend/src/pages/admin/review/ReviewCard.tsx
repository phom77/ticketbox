import { useId, useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink, Card, Field, TextArea } from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { formatAge } from '../queueAge';
import '../adminReview.css';

/** The full submission of the selected item: who and when, labeled sections, and the decision bar at the bottom. */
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
  /** Undefined shows "No organization"; null hides the line. */
  organization?: string | null;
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
    <Card as="article" padding="none" className="rv-detail-card" aria-labelledby={headingId}>
      <header className="rv-header">
        <div className="rv-heading">
          <div className="rv-title">
            <h2 id={headingId} tabIndex={-1} data-review-heading>
              {title}
            </h2>
            {badge}
          </div>
          <p className="rv-muted">
            {organization === null
              ? null
              : (organization ?? t('admin-events:review_noOrganization'))}
            {waitingSince ? (
              <>
                {organization === null ? null : ' · '}
                <time dateTime={waitingSince} title={formatAdminDateTime(waitingSince)}>
                  {t('admin-events:review_waited', { age: formatAge(waitingSince) })}
                </time>
              </>
            ) : null}
          </p>
        </div>
        <ButtonLink size="sm" to={previewTo} icon={<ExternalLink size={15} aria-hidden="true" />}>
          {previewLabel ?? t('admin-events:review_preview')}
        </ButtonLink>
      </header>
      <div className="rv-body">{children}</div>
      {footer ? <footer className="rv-footer">{footer}</footer> : null}
    </Card>
  );
}

/** A labelled block inside a review card (a tinted sub-card). */
export function ReviewSection({
  title,
  children,
  plain = false,
}: {
  title: string;
  children: ReactNode;
  /** No tint, for a section that holds sub-cards of its own. */
  plain?: boolean;
}) {
  const id = useId();
  if (plain)
    return (
      <section className="rv-section rv-section-plain" aria-labelledby={id}>
        <h3 id={id} className="rv-section-title">
          {title}
        </h3>
        {children}
      </section>
    );
  return (
    <Card inset as="section" className="rv-section" aria-labelledby={id}>
      <h3 id={id} className="rv-section-title">
        {title}
      </h3>
      {children}
    </Card>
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
  const needsReason = !reason.trim();
  return (
    <div className="rv-decision">
      <Field
        label={t('admin-events:review_reason')}
        hint={t(mode === 'hold' ? 'review_reasonHintHold' : 'review_reasonHint')}
      >
        <TextArea
          value={reason}
          maxLength={1000}
          rows={2}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {error ? <p role="alert">{error}</p> : null}
      <div className="rv-actions">
        {mode === 'decide' ? (
          <>
            <Button
              variant="danger"
              disabled={busy || needsReason}
              onClick={() => onDecide('REJECT', reason)}
            >
              {t('admin-events:review_reject')}
            </Button>
            <Button
              disabled={busy || needsReason}
              onClick={() => onDecide('REQUEST_CHANGES', reason)}
            >
              {t('admin-events:review_requestChanges')}
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => onDecide('APPROVE', reason)}>
              {approveLabel}
            </Button>
          </>
        ) : (
          <Button disabled={busy || needsReason} onClick={() => onDecide('HOLD', reason)}>
            {t('admin-events:review_hold')}
          </Button>
        )}
      </div>
    </div>
  );
}
