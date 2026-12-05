import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Page, PageHeader, SegmentedControl } from '../../components/ui';
import { ContentChangesQueue } from './ContentChangesQueue';
import { DisruptionRequestsPanel } from './DisruptionRequestsPanel';
import { ReleaseQueue } from './ReleaseQueue';
import { queueViews, type QueueView } from './review/queueView';
import { useOrganizationNames } from './useOrganizationNames';
import { useReviewCounts } from './reviewCounts';
import './adminReview.css';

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
    <Page>
      <PageHeader
        title={t('admin-events:review_title')}
        description={t('admin-events:review_description')}
        actions={
          <SegmentedControl
            label={t('admin-events:review_view')}
            value={view}
            onChange={(value) => update({ view: value })}
            options={queueViews.map((value) => ({
              value,
              label: t(`review_view_${value}`),
            }))}
          />
        }
      />
      <SegmentedControl
        appearance="chips"
        label={t('admin-events:review_tabs')}
        value={tab}
        onChange={(value) => update({ tab: value })}
        options={tabs.map((value) => ({
          value,
          label: t(`review_tab_${value}`),
          count: counts[value],
          countTone: 'warning' as const,
        }))}
      />
      <div className="rv-stack">
        {tab === 'releases' && (
          <ReleaseQueue organizations={organizations} view={view} onChange={refresh} />
        )}
        {tab === 'content' && (
          <ContentChangesQueue organizations={organizations} view={view} onChange={refresh} />
        )}
        {tab === 'schedule' && <DisruptionRequestsPanel view={view} onChange={refresh} />}
      </div>
    </Page>
  );
}
