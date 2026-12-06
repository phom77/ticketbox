import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { zoneLabel } from '../../features/organizations/timezones';
import { useTranslation } from 'react-i18next';
import { Button, Callout, Card, DataTable, DescriptionList, MeterBar } from '../../components/ui';
import {
  getManagedCheckinSummary,
  getPerformanceAdmissions,
  type CheckinSummary,
  type PerformanceAdmission,
} from '../../api/management/checkin';
import { getAdmissionStaff, type AdmissionStaff } from '../../api/organizations';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { formatLanguage } from '../../i18n';
import { useOrganization } from '../../features/organizations/OrganizationProvider';

import './checkinPanel.css';

export const checkinRefreshMs = 15_000;

/** Live admission figures for a released performance. Needs the Events permission. */
export function PerformanceCheckinPanel({ id, timezone }: { id: string; timezone: string }) {
  const organization = useOrganization()?.selected;
  if (!organization?.grants.includes('EVENTS')) return null;
  return (
    <CheckinFigures
      key={`${organization.id}:${id}`}
      id={id}
      organizationId={organization.id}
      timezone={timezone}
    />
  );
}

type Figures = { summary: CheckinSummary; admissions: PerformanceAdmission[]; at: Date };

function CheckinFigures({
  id,
  organizationId,
  timezone,
}: {
  id: string;
  organizationId: string;
  timezone: string;
}) {
  const { t } = useTranslation();
  const [figures, setFigures] = useState<Figures | null>(null);
  const [failed, setFailed] = useState(false);
  const [denied, setDenied] = useState(false);
  const [staff, setStaff] = useState<Map<string, AdmissionStaff>>(new Map());
  const pending = useRef<AbortController | null>(null);
  const stopped = useRef(false);

  const refresh = useCallback(async () => {
    if (stopped.current || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      const [summary, admissions] = await Promise.all([
        getManagedCheckinSummary(id, controller.signal, 'organizer'),
        getPerformanceAdmissions(id, 10, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setFigures({ summary, admissions: admissions.content, at: new Date() });
      setFailed(false);
    } catch (failure) {
      if (isRequestCanceled(failure) || controller.signal.aborted) return;
      if (failure instanceof ApiClientError && (failure.status === 403 || failure.status === 404)) {
        stopped.current = true;
        setDenied(true);
      } else {
        setFailed(true);
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [id]);

  useEffect(() => {
    void refresh();
    let timer: number | undefined;
    function start() {
      window.clearInterval(timer);
      timer = window.setInterval(() => void refresh(), checkinRefreshMs);
    }
    function onVisibility() {
      if (document.visibilityState === 'visible') {
        void refresh();
        start();
      } else {
        window.clearInterval(timer);
      }
    }
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    getAdmissionStaff(organizationId, controller.signal)
      .then((rows) => setStaff(new Map(rows.map((row) => [row.accountId, row]))))
      .catch(() => undefined);
    return () => controller.abort();
  }, [organizationId]);

  const number = new Intl.NumberFormat(formatLanguage());
  const time = (value: string | Date) =>
    new Intl.DateTimeFormat(formatLanguage(), { timeStyle: 'medium', timeZone: timezone }).format(
      new Date(value),
    );

  return (
    <Card
      as="section"
      title={t('performance-checkin:title')}
      aria-label={t('performance-checkin:title')}
    >
      {denied ? (
        <Callout tone="danger" role="alert" title={t('performance-checkin:accessLost')} />
      ) : null}
      {!figures && !failed && !denied ? (
        <p role="status">{t('performance-checkin:loading')}</p>
      ) : null}
      {failed && !denied ? (
        <Callout
          tone="danger"
          role="alert"
          title={t('performance-checkin:failed')}
          actions={
            <Button size="sm" onClick={() => void refresh()}>
              {t('performance-checkin:retry')}
            </Button>
          }
        />
      ) : null}
      {figures ? (
        <FigureDetails
          figures={figures}
          stale={failed || denied}
          staffName={(staffId) =>
            staff.get(staffId)?.fullName ?? t('performance-checkin:staffUnknown')
          }
          format={{ number: (value) => number.format(value), time }}
          timezone={timezone}
          onRefresh={() => void refresh()}
          disabled={denied}
        />
      ) : null}
    </Card>
  );
}

function FigureDetails({
  figures,
  stale,
  staffName,
  format,
  timezone,
  onRefresh,
  disabled,
}: {
  figures: Figures;
  stale: boolean;
  staffName: (staffId: string) => string;
  format: { number: (value: number) => string; time: (value: string | Date) => string };
  timezone: string;
  onRefresh: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { summary, admissions, at } = figures;
  const total = summary.validTickets + summary.usedTickets;
  const percent = total ? Math.min(100, Math.round((summary.checkedIn / total) * 100)) : 0;
  return (
    <div className="checkin-figures" data-stale={stale || undefined}>
      <p className="checkin-headline">
        {t('performance-checkin:admittedOf', {
          checked: format.number(summary.checkedIn),
          total: format.number(total),
        })}
      </p>
      <MeterBar
        value={percent}
        max={100}
        label={t('performance-checkin:progress')}
        valueText={`${percent}%`}
      />
      <DescriptionList
        columns={3}
        items={[
          { label: t('performance-checkin:online'), value: format.number(summary.onlineCheckins) },
          {
            label: t('performance-checkin:offline'),
            value: format.number(summary.offlineCheckins),
          },
          {
            label: t('performance-checkin:guests'),
            value: t('performance-checkin:guestsOf', {
              checked: format.number(summary.guestsCheckedIn),
              total: format.number(summary.guestsTotal),
            }),
          },
        ]}
      />
      <small>{t('performance-checkin:guestsNote')}</small>
      <h3>{t('performance-checkin:perGate')}</h3>
      {summary.gates.length ? (
        <DataTable
          caption={t('performance-checkin:perGate')}
          rows={summary.gates}
          rowKey={(entry) => entry.gate ?? '__none'}
          columns={[
            {
              key: 'gate',
              header: t('performance-checkin:colGate'),
              cell: (entry) => entry.gate ?? t('performance-checkin:noGate'),
            },
            {
              key: 'checkedIn',
              header: t('performance-checkin:admitted'),
              numeric: true,
              cell: (entry) => format.number(entry.checkedIn),
            },
          ]}
        />
      ) : (
        <p>{t('performance-checkin:noGates')}</p>
      )}
      <h3>{t('performance-checkin:recent')}</h3>
      {admissions.length ? (
        <DataTable
          caption={t('performance-checkin:recentCaption')}
          rows={admissions}
          rowKey={(row) => row.id}
          columns={[
            {
              key: 'time',
              header: t('performance-checkin:colTime'),
              cell: (row) => format.time(row.checkedAt),
            },
            {
              key: 'gate',
              header: t('performance-checkin:colGate'),
              cell: (row) => row.gate ?? t('performance-checkin:noGate'),
            },
            {
              key: 'ticket',
              header: t('performance-checkin:colTicket'),
              mono: true,
              cell: (row) => row.referenceCode ?? row.ticketId.slice(0, 8),
            },
            {
              key: 'type',
              header: t('performance-checkin:colType'),
              cell: (row) => row.ticketTypeName ?? '-',
            },
            {
              key: 'staff',
              header: t('performance-checkin:colStaff'),
              cell: (row) => staffName(row.staffId),
            },
          ]}
        />
      ) : (
        <p>{t('performance-checkin:noRecent')}</p>
      )}
      {/* Not a live region: a routine refresh every 15 seconds must not be announced. A failed
          refresh or lost access is announced by the alert above. */}
      {stale ? (
        <Callout tone="warning" title={t('performance-checkin:stale', { time: format.time(at) })} />
      ) : (
        <p>{t('performance-checkin:updated', { time: format.time(at) })}</p>
      )}
      <small>{t('performance-checkin:timesIn', { timezone: zoneLabel(timezone) })}</small>
      <div>
        <Button icon={<RefreshCw size={16} aria-hidden />} disabled={disabled} onClick={onRefresh}>
          {t('performance-checkin:refresh')}
        </Button>
      </div>
    </div>
  );
}
