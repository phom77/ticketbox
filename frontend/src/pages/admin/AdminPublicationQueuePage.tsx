import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ContentChangesQueue } from './ContentChangesQueue';
import { DisruptionRequestsPanel } from './DisruptionRequestsPanel';
import { ReleaseQueue } from './ReleaseQueue';
import { queueViews, type QueueView } from './review/queueView';
import { useOrganizationNames } from './useOrganizationNames';
import { useReviewCounts } from './reviewCounts';
import './adminEvents.css';

const tabs = ['releases', 'content', 'schedule'] as const;
type Tab = (typeof tabs)[number];

/** The review queue: releases, content changes and schedule requests, one tab each. */
export function AdminPublicationQueuePage() {
  const { t } = useTranslation('admin-events');
  const [parameters, setParameters] = useSearchParams();
  const [countRevision, setCountRevision] = useState(0);
  const counts = useReviewCounts(countRevision);
  const organizations = useOrganizationNames();
  const requested = parameters.get('tab');
  if (requested === 'requests') return <Navigate to="/admin/event-review?tab=schedule" replace />;
  const tab: Tab = tabs.find((value) => value === requested) ?? 'releases';
  // Old links carry a release state; anything other than "submitted" is a decided item.
  const legacyState = parameters.get('state');
  const requestedView = parameters.get('view');
  const view: QueueView =
    queueViews.find((value) => value === requestedView) ??
    (tab === 'releases' && legacyState && legacyState !== 'SUBMITTED' ? 'history' : 'waiting');
  const refresh = () => setCountRevision((value) => value + 1);

  function update(next: { tab?: Tab; view?: QueueView }) {
    const search = new URLSearchParams();
    const nextTab = next.tab ?? tab;
    const nextView = next.view ?? view;
    if (nextTab !== 'releases') search.set('tab', nextTab);
    if (nextView === 'history') search.set('view', 'history');
    // Keep the scoping filters of a deep link while the person switches view on the same tab.
    if (!next.tab) {
      for (const key of ['eventId', 'performanceId', 'concertId', 'organizationId']) {
        const value = parameters.get(key);
        if (value) search.set(key, value);
      }
    }
    setParameters(search);
  }

  return (
    <>
      <AdminPageHeader
        title={t('admin-events:review_title')}
        description={t('admin-events:review_description')}
      />
      <div className="review-controls">
        <div
          className="ops-segmented admin-tabs"
          role="tablist"
          aria-label={t('admin-events:review_tabs')}
        >
          {tabs.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => update({ tab: value })}
            >
              {t(`review_tab_${value}`)}
              {counts[value] ? ` (${counts[value]})` : ''}
            </button>
          ))}
        </div>
        <div className="ops-segmented" role="group" aria-label={t('admin-events:review_view')}>
          {queueViews.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => update({ view: value })}
            >
              {t(`review_view_${value}`)}
            </button>
          ))}
        </div>
      </div>
      {tab === 'releases' && (
        <ReleaseQueue organizations={organizations} view={view} onChange={refresh} />
      )}
      {tab === 'content' && (
        <ContentChangesQueue organizations={organizations} view={view} onChange={refresh} />
      )}
      {tab === 'schedule' && <DisruptionRequestsPanel view={view} onChange={refresh} />}
    </>
  );
}
