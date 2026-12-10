import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, QrCode, RefreshCw } from 'lucide-react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getMyTickets, type Ticket, type TicketStatus } from '../../api/tickets';
import { BuyerState } from '../../components/audience';
import { CardGridSkeleton } from '../../components/audience';
import { Button, ButtonLink, SegmentedControl } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import { useAuth } from '../../features/auth/AuthContext';
import { concertTitle } from '../../features/concert/concertText';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import {
  hasPerformanceDetails,
  loadConcertView,
  type EventView,
} from '../../features/event/eventView';
import { useEventPosters } from '../../features/event/useEventPosters';
import { ticketStatusKeys, ticketStatusTones } from '../../features/ticket/walletTabs';
import { DisruptionBanners } from './DisruptionBanners';
import { ReceivedTransferOffers } from './ReceivedTransferOffers';
import {
  eventTimestamp,
  groupTickets,
  summarizeStatuses,
  type ConcertTicketGroup,
} from '../../features/ticket/walletGroups';
import { TicketPassViewer } from './TicketPassViewer';
import { Poster, StatusTag, WalletHeader } from './WalletParts';
import './wallet.css';

type TicketFilter = 'all' | TicketStatus;
type WalletTab = 'upcoming' | 'past';

const filters = [
  ['all', 'customer:myTicketsPage_tatCa'],
  ['VALID', 'customer:myTicketsPage_conHieuLuc'],
  ['USED', ticketStatusKeys.USED],
  ['CANCELLED', ticketStatusKeys.CANCELLED],
  ['TRANSFERRED', ticketStatusKeys.TRANSFERRED],
] as const;

const eventDateTime = dateFormatter({
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function MyTicketsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const preferredConcertId = searchParams.get('concertId');
  return (
    <TicketWallet
      key={JSON.stringify([user?.id, preferredConcertId])}
      preferredConcertId={preferredConcertId}
    />
  );
}

function TicketWallet({ preferredConcertId }: { preferredConcertId: string | null }) {
  const { t } = useTranslation();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [concerts, setConcerts] = useState(() => new Map<string, EventView>());
  const [filter, setFilter] = useState<TicketFilter>('all');
  const [chosenTab, setChosenTab] = useState<WalletTab | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const filterGroup = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const data = await getMyTickets(signal);
        if (signal.aborted) return;
        setTickets(data);
        setError(false);
        setLoading(false);

        // Performance tickets carry their own date and venue; only legacy tickets need Catalog.
        const legacyIds = data
          .filter((ticket) => !hasPerformanceDetails(ticket))
          .map((ticket) => ticket.concertId);
        for (const id of new Set(legacyIds)) {
          void loadConcertView(id, signal)
            .then((concert) => {
              if (signal.aborted || !concert) return;
              setConcerts((previous) => new Map(previous).set(id, concert));
            })
            .catch(() => {
              // Catalog adds display details. Issued tickets remain usable without it.
            });
        }
      } catch (requestError) {
        if (signal.aborted || isRequestCanceled(requestError)) return;
        if (requestError instanceof ApiClientError && [401, 403].includes(requestError.status)) {
          setTickets(null);
        }
        setError(true);
        setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [reloadKey]);

  const groups = useMemo(
    () => groupTickets(tickets ?? [], concerts, preferredConcertId),
    [tickets, concerts, preferredConcertId],
  );
  const posterIds = useMemo(() => groups.map((group) => group.event.eventId ?? group.id), [groups]);
  const posterFor = useEventPosters(posterIds);
  const upcoming = groups.filter((group) => group.upcoming);
  const past = groups.filter((group) => !group.upcoming);
  const tab: WalletTab =
    chosenTab ?? (upcoming.length === 0 && past.length > 0 ? 'past' : 'upcoming');
  const inTab = tab === 'upcoming' ? upcoming : past;

  function reload() {
    if (loading) return;
    setLoading(true);
    setError(false);
    setReloadKey((key) => key + 1);
  }

  const cards = inTab
    .map((group) => ({
      group,
      visible: group.tickets.filter((ticket) => filter === 'all' || ticket.status === filter),
    }))
    .filter(({ visible }) => visible.length > 0);

  return (
    <div className="wl-page">
      <WalletHeader
        title={t('customer:myTicketsPage_myTickets')}
        description={t('wallet:myTickets_intro')}
        aside={
          tickets?.length ? (
            <SegmentedControl<WalletTab>
              label={t('customer:wallet_tabs')}
              value={tab}
              onChange={setChosenTab}
              options={[
                { value: 'upcoming', label: t('customer:wallet_upcoming'), count: upcoming.length },
                { value: 'past', label: t('customer:wallet_past'), count: past.length },
              ]}
            />
          ) : null
        }
      />

      <ReceivedTransferOffers />
      <DisruptionBanners />

      {loading && !tickets ? (
        <CardGridSkeleton count={2} label={t('customer:myTicketsPage_dangTaiVe')} />
      ) : loading ? (
        <p className="wl-muted" role="status">
          {t('customer:myTicketsPage_dangCapNhat')}
        </p>
      ) : null}

      {error ? (
        <BuyerState
          tone="error"
          title={t('customer:myTicketsPage_ticketsUnavailable')}
          actions={<Button onClick={reload}>{t('customer:myTicketsPage_thuLai')}</Button>}
        >
          {t(
            tickets
              ? 'customer:myTicketsPage_refreshFailed'
              : 'customer:myTicketsPage_khongTheTaiVeCuaBan',
          )}
        </BuyerState>
      ) : null}

      {tickets?.length === 0 ? (
        <BuyerState
          tone="empty"
          title={t('customer:myTicketsPage_empty')}
          actions={
            <ButtonLink variant="primary" to="/">
              {t('customer:myTicketsPage_browseEvents')}
            </ButtonLink>
          }
        >
          {t('customer:myTicketsPage_tatCaETicketCuaBanSe')}
        </BuyerState>
      ) : null}

      {tickets?.length ? (
        <>
          <div className="wl-filters" ref={filterGroup}>
            <SegmentedControl<TicketFilter>
              appearance="chips"
              label={t('customer:myTicketsPage_trangThaiVe')}
              value={filter}
              onChange={setFilter}
              options={filters.map(([value, key]) => ({ value, label: t(key) }))}
            />
            <Button
              icon={<RefreshCw size={17} aria-hidden="true" />}
              aria-disabled={loading}
              onClick={reload}
            >
              {t('customer:myTicketsPage_lamMoi')}
            </Button>
          </div>

          {cards.length === 0 ? (
            <BuyerState
              tone="empty"
              title={t(
                filter !== 'all'
                  ? 'customer:myTicketsPage_chuaCoVePhuHop'
                  : tab === 'upcoming'
                    ? 'customer:wallet_noUpcoming'
                    : 'customer:wallet_noPast',
              )}
              actions={
                filter !== 'all' ? (
                  <Button
                    onClick={() => {
                      setFilter('all');
                      queueMicrotask(() =>
                        filterGroup.current
                          ?.querySelector<HTMLElement>('[data-value="all"]')
                          ?.focus(),
                      );
                    }}
                  >
                    {t('customer:myTicketsPage_clearFilter')}
                  </Button>
                ) : tab === 'upcoming' ? (
                  <ButtonLink variant="primary" to="/">
                    {t('customer:myTicketsPage_browseEvents')}
                  </ButtonLink>
                ) : undefined
              }
            />
          ) : (
            <div className="wl-groups">
              {cards.map(({ group, visible }) => (
                <ConcertTicketCard
                  group={group}
                  tickets={visible}
                  poster={group.event.image ?? posterFor(group.event.eventId ?? group.id)}
                  key={group.id}
                />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function ConcertTicketCard({
  group,
  tickets,
  poster,
}: {
  group: ConcertTicketGroup;
  tickets: Ticket[];
  poster: string | null;
}) {
  const { t } = useTranslation();
  const name = concertTitle(group.event);
  const timestamp = eventTimestamp(group.event);
  const headingId = `wallet-event-${encodeURIComponent(group.id)}`;
  const listId = `wallet-list-${encodeURIComponent(group.id)}`;
  const collapsible = tickets.length > 2;
  const [expanded, setExpanded] = useState(false);
  const [viewer, setViewer] = useState<{ startId?: string } | null>(null);
  const valid = tickets.filter((ticket) => ticket.status === 'VALID');
  const showList = !collapsible || expanded;

  return (
    <article className="wl-card wl-group" aria-labelledby={headingId}>
      <Poster wide src={poster} title={name} />
      <div className="wl-group-body">
        <div className="wl-group-tags">
          <StatusTag tone="info">
            {t('customer:myTicketsPage_ticketCount', { count: tickets.length })}
          </StatusTag>
          {summarizeStatuses(tickets).map(({ status, count }) => (
            <StatusTag key={status} tone={ticketStatusTones[status]}>
              {t(`wallet:summary_${status}`, { count })}
            </StatusTag>
          ))}
        </div>
        <h2 className="wl-group-title" id={headingId}>
          {name}
        </h2>
        {timestamp !== null || group.event.venue ? (
          <p className="wl-group-line">
            {timestamp !== null ? (
              <time dateTime={group.event.date}>{eventDateTime.format(timestamp)}</time>
            ) : null}
            {timestamp !== null && group.event.venue ? ' · ' : null}
            {group.event.venue}
          </p>
        ) : null}
      </div>
      {valid.length ? (
        <div className="wl-group-action">
          <Button
            variant="primary"
            icon={<QrCode size={18} aria-hidden="true" />}
            aria-label={t('wallet:group_actionNamed', {
              action: t(valid.length === 1 ? 'wallet:group_showQr' : 'wallet:group_viewTickets'),
              name,
            })}
            onClick={() => setViewer({})}
          >
            {t(valid.length === 1 ? 'wallet:group_showQr' : 'wallet:group_viewTickets')}
          </Button>
        </div>
      ) : null}
      <div className="wl-group-list">
        {collapsible ? (
          <button
            type="button"
            className="wl-text-action"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded((value) => !value)}
          >
            <ChevronDown size={16} aria-hidden="true" data-open={expanded ? '' : undefined} />
            {t(expanded ? 'wallet:group_hideList' : 'wallet:group_showList', {
              count: tickets.length,
            })}
          </button>
        ) : null}
        {showList ? (
          <ul className="wl-tickets" id={listId}>
            {tickets.map((ticket) => (
              <TicketRow
                key={ticket.id}
                ticket={ticket}
                position={group.tickets.indexOf(ticket) + 1}
                onShowQr={() => setViewer({ startId: ticket.id })}
              />
            ))}
          </ul>
        ) : null}
      </div>
      {viewer && valid.length ? (
        <TicketPassViewer
          tickets={valid}
          startId={viewer.startId}
          eventTitle={name}
          onClose={() => setViewer(null)}
        />
      ) : null}
    </article>
  );
}

function TicketRow({
  ticket,
  position,
  onShowQr,
}: {
  ticket: Ticket;
  position: number;
  onShowQr: () => void;
}) {
  const { t } = useTranslation();
  const seat = seatDescription(ticket);
  const detail = `/my-tickets/${encodeURIComponent(ticket.id)}`;
  const name = [
    ticket.ticketTypeName,
    seat || (ticket.referenceCode ? '' : t('customer:myTicketsPage_ticketNumber', { position })),
  ]
    .filter(Boolean)
    .join(' · ');
  const label = ticket.referenceCode || name;
  const valid = ticket.status === 'VALID';
  return (
    <li className="wl-ticket">
      <StatusTag tone={ticketStatusTones[ticket.status]}>
        {t(ticketStatusKeys[ticket.status])}
      </StatusTag>
      <span className="wl-ticket-seat">{name}</span>
      {ticket.referenceCode ? (
        <span className="wl-mono wl-ticket-code">
          <span className="sr-only">{t('customer:myTicketsPage_maVe')} </span>
          {ticket.referenceCode}
        </span>
      ) : (
        <span />
      )}
      <span className="wl-ticket-actions">
        {valid ? (
          <button
            type="button"
            className="wl-text-action"
            aria-label={t('customer:myTicketsPage_namedAction', {
              action: t('wallet:row_showQr'),
              name: label,
            })}
            onClick={onShowQr}
          >
            {t('wallet:row_showQr')}
          </button>
        ) : null}
        <Link
          className="wl-text-action"
          to={detail}
          aria-label={t('customer:myTicketsPage_namedAction', {
            action: t('wallet:row_details'),
            name: label,
          })}
        >
          {t('wallet:row_details')}
        </Link>
      </span>
    </li>
  );
}
