import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isRequestCanceled } from '../../../api/client';
import { getOperationsEvents } from '../../../api/operations';
import { getApprovedOrganizations, type ApprovedOrganization } from '../../../api/organizations';
import {
  Callout,
  DateRangePopover,
  FilterBar,
  formatDateRange,
  SegmentedControl,
  type FilterChip,
} from '../../../components/ui';
import { WorkspaceCombobox } from '../../../components/WorkspaceCombobox';
import {
  periodError,
  periodPresets,
  presetOf,
  presetRange,
  type PeriodPreset,
} from '../../../features/reporting/salesPeriod';
import type { AdminReportFilterValues } from './useAdminReportFilters';
import './adminReports.css';

/** One filter bar for the Sales, Operations and Reconciliation tabs. Changes apply at once. */
export function AdminReportFilters({
  values,
  update,
  today,
  showScope = true,
}: {
  values: AdminReportFilterValues;
  update: (changes: Record<string, string | undefined>) => void;
  today: string;
  /** False hides the organization and event filters, for tabs that cannot narrow by them. */
  showScope?: boolean;
}) {
  const { t } = useTranslation();
  const [organizations, setOrganizations] = useState<ApprovedOrganization[]>([]);
  const [events, setEvents] = useState<{ id: string; title: string }[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const preset = presetOf(values.from, values.to, today);
  const [custom, setCustom] = useState(preset === 'custom' && values.explicitPeriod);
  const [picking, setPicking] = useState(false);
  const periodRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    getApprovedOrganizations(controller.signal)
      .then(setOrganizations)
      .catch((failure: unknown) => {
        if (!isRequestCanceled(failure)) setLoadFailed(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getOperationsEvents(
      'admin',
      { organizationId: values.organizationId || undefined, size: 100 },
      controller.signal,
    )
      .then((page) => setEvents(page.content.map(({ id, title }) => ({ id, title }))))
      .catch((failure: unknown) => {
        if (!isRequestCanceled(failure)) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [values.organizationId]);

  const organizationName = organizations.find((item) => item.id === values.organizationId)?.name;
  const eventTitle = events.find((item) => item.id === values.eventId)?.title;

  function choose(next: PeriodPreset) {
    if (next === 'custom') {
      setPicking(true);
      return;
    }
    setCustom(false);
    update(presetRange(next, today));
  }

  const chips: FilterChip[] = [
    ...(values.organizationId
      ? [
          {
            key: 'organization',
            label: organizationName ?? t('admin-platform:filters_organization'),
            onRemove: () => update({ organizationId: undefined, eventId: undefined }),
          },
        ]
      : []),
    ...(values.eventId
      ? [
          {
            key: 'event',
            label: eventTitle ?? t('admin-platform:filters_event'),
            onRemove: () => update({ eventId: undefined }),
          },
        ]
      : []),
  ];

  const problem = values.error;
  const showCustom = custom || picking || (preset === 'custom' && values.explicitPeriod);

  return (
    <div className="admin-reports-filters">
      <FilterBar
        chips={showScope ? chips : []}
        onClearAll={() => update({ organizationId: undefined, eventId: undefined })}
      >
        <div className="admin-reports-period" ref={periodRef}>
          <SegmentedControl
            label={t('operations-reports:salesPeriod')}
            value={showCustom ? 'custom' : preset}
            onChange={choose}
            options={periodPresets.map((option) => ({
              value: option,
              label:
                option === 'custom' && showCustom && !problem
                  ? formatDateRange({ from: values.from, to: values.to })
                  : t(`operations-reports:salesPreset_${option}`),
            }))}
          />
        </div>
        <DateRangePopover
          open={picking}
          anchorRef={periodRef}
          value={{ from: values.from, to: values.to }}
          validate={(range) => {
            const failed = periodError(range.from, range.to);
            if (!failed) return undefined;
            return failed === 'tooLong'
              ? t('operations-reports:salesPeriodTooLong', { days: 1096 })
              : t(`operations-reports:salesPeriod_${failed}`);
          }}
          onApply={(range) => {
            setCustom(true);
            setPicking(false);
            update(range);
          }}
          onCancel={() => setPicking(false)}
        />
        {showScope ? (
          <>
            <label className="admin-reports-field">
              <span>{t('admin-platform:filters_organization')}</span>
              <WorkspaceCombobox
                label={t('admin-platform:filters_organization')}
                placeholder={t('admin-platform:filters_searchOrganizations')}
                noMatchLabel={t('admin-platform:filters_noOrganizations')}
                value={values.organizationId}
                onChange={(id) => update({ organizationId: id || undefined, eventId: undefined })}
                options={[
                  { value: '', label: t('admin-platform:filters_allOrganizations') },
                  ...organizations.map(({ id, name }) => ({ value: id, label: name })),
                ]}
              />
            </label>
            <label className="admin-reports-field">
              <span>{t('admin-platform:filters_event')}</span>
              <WorkspaceCombobox
                label={t('admin-platform:filters_event')}
                placeholder={t('admin-platform:filters_searchEvents')}
                noMatchLabel={t('admin-platform:filters_noEvents')}
                value={values.eventId}
                onChange={(id) => update({ eventId: id || undefined })}
                options={[
                  { value: '', label: t('admin-platform:filters_allEvents') },
                  ...events.map(({ id, title }) => ({ value: id, label: title })),
                  ...(values.eventId && !eventTitle
                    ? [{ value: values.eventId, label: t('admin-platform:filters_selectedEvent') }]
                    : []),
                ]}
              />
            </label>
          </>
        ) : null}
      </FilterBar>
      {problem ? (
        <Callout
          tone="warning"
          role="alert"
          title={
            problem === 'tooLong'
              ? t('operations-reports:salesPeriodTooLong', { days: 1096 })
              : t(`operations-reports:salesPeriod_${problem}`)
          }
        />
      ) : null}
      {loadFailed ? (
        <p className="admin-reports-note" role="status">
          {t('admin-platform:filters_loadError')}
        </p>
      ) : null}
    </div>
  );
}
