import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { dateFormatter } from '../../data/formatters';
import { formatAge } from './queueAge';
import { previewPath } from './previewPath';

const submitted = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

/** Organization, submission time with age, and a preview link for one queued submission. */
export function SubmissionMeta({
  organization,
  submittedAt,
  eventId,
  organizationId,
}: {
  organization?: string;
  submittedAt: string | null;
  eventId: string;
  organizationId: string | null;
}) {
  const { t } = useTranslation();
  return (
    <span className="submission-meta">
      <span>{organization ?? t('admin:ops_noOrganization')}</span>
      {submittedAt ? (
        <span>
          {t('admin:ops_submittedAt', {
            when: submitted.format(new Date(submittedAt)),
            age: formatAge(submittedAt),
          })}
        </span>
      ) : null}
      <Link to={previewPath(eventId, organizationId)} onClick={(event) => event.stopPropagation()}>
        {t('admin:ops_preview')}
      </Link>
    </span>
  );
}
