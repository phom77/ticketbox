import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getManagedCheckinSummary, type CheckinSummary } from '../../../api/management/checkin';
import { getSalesOnSale, getSalesUpcoming, type SalesPerformanceStatus } from '../../../api/sales';
import { ButtonLink, Card, DataTable } from '../../../components/ui';
import { dashboardTime } from '../../../features/operations-dashboard/dashboardContext';
import { integer } from '../../../features/reporting/salesFormat';
import { SoldMeter } from '../../../features/workspace/SoldMeter';
import { salesLink } from './salesLink';
import { SectionView } from './SectionView';
import { useSection } from './useSection';

const performanceLink = (item: SalesPerformanceStatus) =>
  salesLink({ eventId: item.eventId, performanceId: item.performanceId });

/** Tickets sold of capacity, or just the sold count when the capacity is unknown. */
function Sold({ item }: { item: SalesPerformanceStatus }) {
  const { t } = useTranslation('operations-dashboard');
  if (item.capacity && item.capacity > 0)
    return <SoldMeter sold={item.netTickets} capacity={item.capacity} />;
  return (
    <span>
      {t('operations-dashboard:salesTickets', { tickets: integer.format(item.netTickets) })}
    </span>
  );
}

export function OrganizerOnSale() {
  const { t } = useTranslation('operations-dashboard');
  const load = useCallback((signal: AbortSignal) => getSalesOnSale(signal), []);
  const [result, retry] = useSection(load);
  return (
    <Card
      title={t('operations-dashboard:salesOnSaleNow')}
      action={
        <ButtonLink size="sm" to={salesLink()}>
          {t('operations-dashboard:openSalesReport')}
        </ButtonLink>
      }
    >
      <SectionView result={result} retry={retry}>
        {(items) =>
          items.length === 0 ? (
            <p className="org-dash-muted">{t('operations-dashboard:noOnSale')}</p>
          ) : (
            <ul className="org-onsale">
              {items.map((item) => (
                <li key={item.performanceId}>
                  <span className="org-onsale-copy">
                    <Link to={performanceLink(item)}>{item.title}</Link>
                    <time className="org-dash-muted" dateTime={item.startsAt}>
                      {dashboardTime.format(new Date(item.startsAt))}
                    </time>
                  </span>
                  <Sold item={item} />
                </li>
              ))}
            </ul>
          )
        }
      </SectionView>
    </Card>
  );
}

type Upcoming = { item: SalesPerformanceStatus; checkin: CheckinSummary | null };

/** Performances starting within a week; the check-in column needs EVENTS (the check-in summary is EVENTS-only). */
export function OrganizerNextSevenDays({ events }: { events: boolean }) {
  const { t } = useTranslation('operations-dashboard');
  const load = useCallback(
    async (signal: AbortSignal): Promise<Upcoming[]> => {
      const items = await getSalesUpcoming(7, signal);
      return Promise.all(
        items.map(async (item) => ({
          item,
          checkin: events
            ? await getManagedCheckinSummary(item.performanceId, signal, 'organizer').catch(
                () => null,
              )
            : null,
        })),
      );
    },
    [events],
  );
  const [result, retry] = useSection(load);
  return (
    <Card title={t('operations-dashboard:nextSevenDays')} padding="none">
      <SectionView result={result} retry={retry}>
        {(rows) => (
          <DataTable
            caption={t('operations-dashboard:nextSevenDays')}
            rows={rows}
            rowKey={(row) => row.item.performanceId}
            getRowHref={(row) => performanceLink(row.item)}
            empty={<p>{t('operations-dashboard:noUpcoming')}</p>}
            columns={[
              {
                key: 'title',
                header: t('operations-dashboard:colPerformance'),
                cell: (row) => <strong>{row.item.title}</strong>,
              },
              {
                key: 'starts',
                header: t('operations-dashboard:colStarts'),
                mono: true,
                cell: (row) => (
                  <time dateTime={row.item.startsAt}>
                    {dashboardTime.format(new Date(row.item.startsAt))}
                  </time>
                ),
              },
              {
                key: 'sold',
                header: t('operations-dashboard:colSold'),
                cell: (row) => <Sold item={row.item} />,
              },
              ...(events
                ? [
                    {
                      key: 'checkin',
                      header: t('operations-dashboard:colCheckin'),
                      cell: ({ checkin }: Upcoming) =>
                        checkin
                          ? t('operations-dashboard:checkedIn', {
                              checked: integer.format(checkin.checkedIn),
                              total: integer.format(checkin.validTickets + checkin.usedTickets),
                            })
                          : t('operations-dashboard:checkinUnavailable'),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </SectionView>
    </Card>
  );
}
