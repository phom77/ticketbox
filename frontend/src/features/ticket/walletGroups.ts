import type { Ticket, TicketStatus } from '../../api/tickets';
import { ticketView, type EventView } from '../event/eventView';
import { isUpcomingEvent } from './walletTabs';

export type ConcertTicketGroup = {
  id: string;
  tickets: Ticket[];
  event: EventView;
  upcoming: boolean;
};

export const ticketStatusOrder = [
  'VALID',
  'USED',
  'CANCELLED',
  'TRANSFERRED',
] as const satisfies readonly TicketStatus[];

export function eventTimestamp(event: Pick<EventView, 'date'>) {
  const timestamp = Date.parse(event.date);
  return Number.isFinite(timestamp) ? timestamp : null;
}

/** How many tickets are in each status, in a fixed order, leaving out statuses with none. */
export function summarizeStatuses(tickets: readonly Pick<Ticket, 'status'>[]) {
  return ticketStatusOrder
    .map((status) => ({
      status,
      count: tickets.filter((ticket) => ticket.status === status).length,
    }))
    .filter(({ count }) => count > 0);
}

/**
 * One group per event. Upcoming events come first by date, past ones most recent first, and the event the
 * buyer arrived for (preferredConcertId) leads.
 */
export function groupTickets(
  tickets: readonly Ticket[],
  concerts: ReadonlyMap<string, EventView>,
  preferredConcertId: string | null,
  now = Date.now(),
): ConcertTicketGroup[] {
  const groups = new Map<string, ConcertTicketGroup>();
  for (const ticket of tickets) {
    const current = groups.get(ticket.concertId);
    if (current) current.tickets.push(ticket);
    else
      groups.set(ticket.concertId, {
        id: ticket.concertId,
        event: ticketView(ticket, concerts.get(ticket.concertId)),
        tickets: [ticket],
        upcoming: false,
      });
  }
  const list = [...groups.values()];
  for (const group of list) {
    group.upcoming = isUpcomingEvent(
      eventTimestamp(group.event),
      group.tickets.map((ticket) => ticket.status),
      now,
    );
  }
  return list.sort((left, right) => {
    if (left.id === preferredConcertId) return -1;
    if (right.id === preferredConcertId) return 1;
    const leftDate = eventTimestamp(left.event);
    const rightDate = eventTimestamp(right.event);
    if (leftDate === rightDate) return 0;
    if (left.upcoming) return (leftDate ?? Infinity) - (rightDate ?? Infinity);
    return (rightDate ?? -Infinity) - (leftDate ?? -Infinity);
  });
}
