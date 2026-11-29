import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ContentChangesQueue } from './ContentChangesQueue';
import { DisruptionRequestsPanel } from './DisruptionRequestsPanel';
import { ReleaseQueue } from './ReleaseQueue';
import { useOrganizationNames } from './useOrganizationNames';
import { useReviewCounts } from './reviewCounts';
import './SubmissionMeta.css';

const tabs = ['releases', 'content', 'schedule'] as const;
type Tab = (typeof tabs)[number];

/** The review queue: releases, content changes and schedule requests, one tab each. */
export function AdminPublicationQueuePage() {
  const { t } = useTranslation();
  const [parameters, setParameters] = useSearchParams();
  const [countRevision] = useState(0);
  const counts = useReviewCounts(countRevision);
  const organizations = useOrganizationNames();
  const requested = parameters.get('tab');
  if (requested === 'requests') return <Navigate to="/admin/event-review?tab=schedule" replace />;
  const tab: Tab = tabs.find((value) => value === requested) ?? 'releases';

  function choose(next: Tab) {
    setParameters(next === 'releases' ? {} : { tab: next });
  }

  return (
    <>
      <AdminPageHeader title={t('shared:releaseQueue')} description={t('admin:ops_reviewIntro')} />
      <div className="ops-segmented" role="group" aria-label={t('event-content:queueTabs')}>
        {tabs.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => choose(value)}
          >
            {t(`admin:ops_tab_${value}`)}
            {counts[value] ? ` (${counts[value]})` : ''}
          </button>
        ))}
      </div>
      {tab === 'releases' && <ReleaseQueue organizations={organizations} />}
      {tab === 'content' && <ContentChangesQueue organizations={organizations} />}
      {tab === 'schedule' && <DisruptionRequestsPanel />}
    </>
  );
}
