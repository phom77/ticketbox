import { CalendarClock, Send, ShieldCheck } from 'lucide-react';
import { zoneLabel } from '../../features/organizations/timezones';
import { useTranslation } from 'react-i18next';
import type {
  LayoutDraft,
  ManagedEvent,
  ManagedPerformance,
  Publication,
  SaleDraft,
} from '../../api/performanceManagement';
import { formatMoney, numberFormatter } from '../../data/formatters';
import { Button, Callout, Card, DescriptionList, OptionCardGroup } from '../../components/ui';
import type { BadgeTone } from '../../components/ui/statusTones';
import {
  checkPublishAt,
  formatPerformanceDateTime,
  toPerformanceLocalDateTime,
} from '../../features/performance/performanceDateTime';
import { PerformanceDateTimeField } from '../../features/performance/PerformanceDateTimeField';
import { sellingModelLabels, type SellingModel } from './performanceSetup';
import './ReviewPerformance.css';

const number = numberFormatter();

const releaseTones: Record<string, BadgeTone> = {
  RELEASED: 'success',
  SCHEDULED: 'info',
  SUBMITTED: 'info',
  PENDING: 'warning',
  HELD: 'warning',
  MISSED: 'danger',
  REJECTED: 'danger',
  CHANGES_REQUESTED: 'warning',
  SUPERSEDED: 'neutral',
};

export function ReviewPerformance({
  event,
  performance,
  layout,
  sale,
  model,
  issues,
  immutable,
  disabled,
  ready,
  dirty,
  onEdit,
  onEditSchedule,
  onEditEvent,
  onPublish,
  publishAt,
  onPublishAt,
  releaseMode,
  onReleaseMode,
  publication,
}: {
  event: ManagedEvent;
  performance: ManagedPerformance;
  layout: LayoutDraft['layout'];
  sale: SaleDraft;
  model: SellingModel | null;
  issues: string[];
  immutable: boolean;
  disabled: boolean;
  ready: boolean;
  dirty: boolean;
  onEdit: () => void;
  onEditSchedule?: () => void;
  onEditEvent?: () => void;
  onPublish: () => void;
  publishAt: string;
  onPublishAt: (value: string) => void;
  releaseMode: 'SCHEDULED' | 'ON_APPROVAL';
  onReleaseMode: (value: 'SCHEDULED' | 'ON_APPROVAL') => void;
  publication: Publication | null;
}) {
  const { t, i18n } = useTranslation('performances');
  const format = (time: string | null) =>
    formatPerformanceDateTime(time, performance.timezone, i18n.resolvedLanguage);
  const review = publication?.review;
  const state =
    review?.state === 'RELEASED' && !publication?.ticketingAcknowledged ? 'PENDING' : review?.state;
  const releaseTime = review?.publishAt
    ? `${formatPerformanceDateTime(review.publishAt, performance.timezone, i18n.resolvedLanguage)} (${zoneLabel(performance.timezone)})`
    : t('scheduling:releaseWhenApproved');
  const release = publishAt ? checkPublishAt(publishAt, performance, Date.now()) : null;
  const releaseError = release && !release.ok ? t(`performances:publishAt_${release.reason}`) : '';
  function suggestPublishAt(instant: number) {
    onPublishAt(toPerformanceLocalDateTime(new Date(instant).toISOString(), performance.timezone));
  }
  const soon = Math.ceil((Date.now() + 15 * 60_000) / 300_000) * 300_000;
  const saleOpens = Date.parse(performance.saleStartAt ?? '');
  const activeOffers = sale.offers.filter((offer) => offer.active);
  const groups = new Map(sale.groups.map((group) => [group.id, group]));
  const activeGroupIds = new Set(activeOffers.map((offer) => offer.groupId));
  const capacity = sale.groups.reduce(
    (total, group) => (activeGroupIds.has(group.id) ? total + group.capacity : total),
    0,
  );
  // An offer without its own window follows the performance sale window.
  const sameTime = (own: string | null | undefined, shared: string | null | undefined) =>
    !own || !shared || Date.parse(own) === Date.parse(shared);
  const sameWindow = (offer: SaleDraft['offers'][number]) =>
    sameTime(offer.saleStartAt, performance.saleStartAt) &&
    sameTime(offer.saleEndAt, performance.saleEndAt);
  const stepFor = (issue: string): { label: string; go: () => void } | null => {
    if (issue === 'classificationMissingIssue')
      return onEditEvent ? { label: t('performances:reviewFixEvent'), go: onEditEvent } : null;
    if (['reviewMissingSaleStart', 'reviewSaleEnded'].includes(issue) && onEditSchedule)
      return { label: t('performances:reviewFixSchedule'), go: onEditSchedule };
    return { label: t('performances:reviewFixTickets'), go: onEdit };
  };
  const blocked = !immutable && !ready;
  return (
    <section className="performance-review" aria-labelledby="performance-review-heading">
      <div className="performance-review-grid">
        <Card title={t('performances:reviewShow')} headingLevel={3}>
          <DescriptionList
            columns={1}
            items={[
              { label: t('performances:title'), value: event.title },
              {
                label: t('performances:setupSellingModel'),
                value: model ? t(sellingModelLabels[model]) : null,
                hidden: !model,
              },
              {
                label: t('performances:venueSpace'),
                value: (
                  <>
                    {performance.venueName} · {performance.spaceName}
                    <br />
                    {performance.venueAddress}
                  </>
                ),
              },
              {
                label: t('performances:reviewShowTimes'),
                value: (
                  <>
                    {format(performance.startsAt)} – {format(performance.endsAt)}
                  </>
                ),
              },
              {
                label: t('performances:doorsOpenAt'),
                value: format(performance.doorsOpenAt),
                hidden: !performance.doorsOpenAt,
              },
              { label: t('performances:timezone'), value: zoneLabel(performance.timezone) },
            ]}
          />
        </Card>
        <Card title={t('performances:reviewSales')} headingLevel={3}>
          <DescriptionList
            columns={1}
            items={[
              {
                label: t('performances:reviewSalesWindow'),
                value: (
                  <>
                    {format(performance.saleStartAt)} – {format(performance.saleEndAt)}
                  </>
                ),
              },
              {
                label: t('performances:maxPerAccount'),
                value: number.format(performance.maxPerAccount),
              },
              {
                label: t('performances:publicListing'),
                value: t(performance.publicVisible ? 'reviewPublic' : 'reviewPrivate'),
              },
              {
                label: t('performances:reviewMapSections'),
                value: layout ? number.format(layout.sections.length) : null,
                hidden: !layout,
              },
              { label: t('performances:reviewTotalCapacity'), value: number.format(capacity) },
            ]}
          />
          {!layout && <p className="performance-review-note">{t('performances:reviewMapless')}</p>}
        </Card>
      </div>
      <Card title={t('performances:reviewTicketTypes')} headingLevel={3}>
        {activeOffers.length > 0 ? (
          <ul className="performance-review-offers">
            {activeOffers.map((offer) => {
              const sectionLabel = groups.get(offer.groupId)?.sectionLabel;
              return (
                <li key={offer.id}>
                  <div className="performance-review-offer-head">
                    <strong>{offer.name}</strong>
                    <span>{formatMoney(offer.price, offer.currency)}</span>
                  </div>
                  {sectionLabel && sectionLabel !== offer.name && <div>{sectionLabel}</div>}
                  {!sameWindow(offer) && (
                    <div>
                      {format(offer.saleStartAt)} – {format(offer.saleEndAt)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Callout tone="warning" title={t('performances:reviewNoActiveOffer')} />
        )}
      </Card>
      {state && (
        <Callout
          tone={releaseTones[state] ?? 'neutral'}
          role="status"
          title={
            <>
              {t(`shared:release_${state}`)} · {releaseTime}
            </>
          }
          description={review?.reason || undefined}
        />
      )}
      {blocked && (
        <Callout tone="warning" title={t('performances:reviewFixBeforePublishing')}>
          <ul className="performance-review-issues">
            {dirty && (
              <li>
                {t('performances:reviewUnsavedTickets')}{' '}
                <Button size="sm" variant="ghost" disabled={disabled} onClick={onEdit}>
                  {t('performances:reviewFixTickets')}
                </Button>
              </li>
            )}
            {issues.map((issue) => {
              const fix = stepFor(issue);
              return (
                <li key={issue}>
                  {t(issue)}{' '}
                  {fix && (
                    <Button size="sm" variant="ghost" disabled={disabled} onClick={fix.go}>
                      {fix.label}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Callout>
      )}
      {!immutable && (
        <Card
          title={t('scheduling:releaseChoice')}
          headingLevel={3}
          className="performance-release"
        >
          <OptionCardGroup
            label={t('scheduling:releaseChoice')}
            value={releaseMode}
            onChange={(value) => !disabled && onReleaseMode(value)}
            columns={2}
            options={[
              {
                value: 'ON_APPROVAL',
                title: t('scheduling:releaseOnApproval'),
                description: t('scheduling:releaseOnApprovalHelp'),
                icon: <ShieldCheck size={20} aria-hidden />,
                disabled,
              },
              {
                value: 'SCHEDULED',
                title: t('scheduling:releaseScheduled'),
                icon: <CalendarClock size={20} aria-hidden />,
                disabled,
              },
            ]}
          />
          {releaseMode === 'SCHEDULED' && (
            <div className="performance-release-time performance-form">
              <PerformanceDateTimeField
                name="publishAt"
                timeZone={performance.timezone}
                label={t('shared:releasePublishAt')}
                value={publishAt}
                onChange={onPublishAt}
                required
                disabled={disabled}
                max={
                  performance.saleStartAt
                    ? toPerformanceLocalDateTime(performance.saleStartAt, performance.timezone)
                    : undefined
                }
                error={releaseError}
              />
              <div className="performance-release-chips">
                <Button
                  size="sm"
                  disabled={disabled || !(saleOpens > soon)}
                  onClick={() => suggestPublishAt(soon)}
                >
                  {t('performances:publishAtSoon')}
                </Button>
                <Button
                  size="sm"
                  disabled={disabled || !(saleOpens > Date.now() + 60_000)}
                  onClick={() => suggestPublishAt(saleOpens)}
                >
                  {t('performances:publishAtSaleStart')}
                </Button>
              </div>
            </div>
          )}
          <div className="performance-review-submit">
            <Button
              variant="primary"
              icon={<Send size={16} aria-hidden />}
              disabled={
                disabled || !ready || (releaseMode === 'SCHEDULED' && (!publishAt || !release?.ok))
              }
              onClick={onPublish}
            >
              {t('shared:releaseSend')}
            </Button>
          </div>
        </Card>
      )}
    </section>
  );
}
