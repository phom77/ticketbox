import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, FileBarChart, ShoppingCart } from 'lucide-react';
import { getAdminTicketTypes } from '../../api/admin';
import type { TicketType } from '../../api/concerts';
import type { ManagedPerformance } from '../../api/performanceManagement';
import { dateFormatter, formatMoney } from '../../data/formatters';
import { useOrganization } from '../../features/organizations/OrganizationProvider';
import { useBuyerLinks } from '../../features/ticket/buyerInformation';
import { Button, ButtonLink, Callout, Card, DataTable, DescriptionList } from '../../components/ui';
import { performanceStatusKey } from './performanceSetup';
import { PerformanceGuests } from './PerformanceGuests';

/**
 * A concert created before the native workspace. Organizers can read it and run guests, orders and reports;
 * changes go through TicketBox support, so there is nothing to edit here.
 */
export function LegacyConcertSummary({
  eventId,
  performance,
  title,
}: {
  eventId: string;
  performance: ManagedPerformance;
  title: string;
}) {
  const { t } = useTranslation();
  const { supportUrl } = useBuyerLinks();
  const canViewOrders = !!useOrganization()?.selected?.grants.includes('FINANCE');
  // Times are shown where the performance takes place, whatever zone the organizer's device is in.
  const dateTime = useMemo(
    () =>
      dateFormatter({
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: performance.timezone || 'Asia/Ho_Chi_Minh',
        timeZoneName: 'short',
      }),
    [performance.timezone],
  );
  const concertId = performance.legacyConcertId ?? performance.id;
  const [types, setTypes] = useState<TicketType[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getAdminTicketTypes(concertId, controller.signal, 'organizer')
      .then((result) => {
        if (!controller.signal.aborted) setTypes(result);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(failure instanceof Error ? failure.message : t('performances:saveFailed'));
      });
    return () => controller.abort();
  }, [concertId, retry, t]);

  const money = (value: number) => formatMoney(value, 'VND');
  return (
    <div className="performance-admin legacy-concert-summary">
      <Callout
        tone="info"
        title={t('event-content:legacyTitle')}
        description={t('event-content:legacyHelp')}
      />
      <Card
        action={
          <div className="performance-flow-actions">
            <ButtonLink
              size="sm"
              to={'/organizer/events/' + encodeURIComponent(eventId) + '/preview'}
              icon={<Eye size={16} aria-hidden="true" />}
            >
              {t('event-content:preview')}
            </ButtonLink>
            <ButtonLink
              size="sm"
              to={'/organizer/reports?concertId=' + encodeURIComponent(concertId)}
              icon={<FileBarChart size={16} aria-hidden="true" />}
            >
              {t('event-content:legacyReport')}
            </ButtonLink>
            {canViewOrders && (
              <ButtonLink
                size="sm"
                to={'/organizer/orders?concertId=' + encodeURIComponent(concertId)}
                icon={<ShoppingCart size={16} aria-hidden="true" />}
              >
                {t('event-content:legacyOrders')}
              </ButtonLink>
            )}
          </div>
        }
      >
        <DescriptionList
          items={[
            {
              label: t('event-content:legacyStatus'),
              value: t(performanceStatusKey(performance)),
            },
            {
              label: t('event-content:legacyStarts'),
              value: dateTime.format(new Date(performance.startsAt)),
            },
            {
              label: t('event-content:legacyVenue'),
              value: (
                <>
                  {performance.venueName}
                  {performance.venueAddress ? <small> · {performance.venueAddress}</small> : null}
                </>
              ),
            },
            {
              label: t('event-content:legacySales'),
              value:
                (performance.saleStartAt
                  ? dateTime.format(new Date(performance.saleStartAt))
                  : '—') +
                (performance.saleEndAt
                  ? ' – ' + dateTime.format(new Date(performance.saleEndAt))
                  : ''),
            },
          ]}
        />
      </Card>

      <Card title={t('event-content:legacyTickets')} padding="none">
        {error ? (
          <Callout
            tone="danger"
            role="alert"
            title={error}
            actions={
              <Button
                onClick={() => {
                  setError('');
                  setRetry((value) => value + 1);
                }}
              >
                {t('performances:refresh')}
              </Button>
            }
          />
        ) : !types ? (
          <p role="status" className="performance-flow-help legacy-pad">
            {t('performances:loading')}
          </p>
        ) : (
          <DataTable
            caption={t('event-content:legacyTickets')}
            rows={types}
            rowKey={(type) => type.id}
            empty={<p>{t('event-content:legacyNoTickets')}</p>}
            columns={[
              {
                key: 'name',
                header: t('event-content:legacyTicketName'),
                cell: (type) => type.name,
              },
              {
                key: 'price',
                header: t('event-content:legacyTicketPrice'),
                numeric: true,
                cell: (type) => money(type.price),
              },
              {
                key: 'available',
                header: t('event-content:legacyTicketAvailable'),
                numeric: true,
                cell: (type) => type.availableQty + ' / ' + type.totalQuantity,
              },
            ]}
          />
        )}
      </Card>

      <Card
        title={t('event-content:requestChangeTitle')}
        description={t('event-content:requestChangeBody', { title })}
      >
        {supportUrl ? (
          <a
            className="tb-button tb-button-primary"
            href={supportUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span>{t('event-content:requestChangeAction')}</span>
          </a>
        ) : (
          <p className="performance-flow-help">{t('event-content:requestChangeNoContact')}</p>
        )}
      </Card>

      <h3 className="performance-step-heading">{t('event-content:guestsTitle')}</h3>
      <PerformanceGuests performanceId={concertId} label={title} released />
    </div>
  );
}
