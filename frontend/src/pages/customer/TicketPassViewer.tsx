import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Ticket } from '../../api/tickets';
import { Badge, Dialog, IconButton, Mono } from '../../components/audience';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import { ticketStatusKeys, ticketStatusTones } from '../../features/ticket/walletTabs';
import './wallet.css';

const SWIPE_DISTANCE = 48;

/**
 * Shows the QR passes of one event one at a time: previous and next buttons, arrow keys, swipe on touch,
 * a numbered strip and an "x of n" count. Only tickets that can be used for entry belong here.
 */
export function TicketPassViewer({
  tickets,
  startId,
  eventTitle,
  onClose,
}: {
  tickets: Ticket[];
  startId?: string;
  eventTitle: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      tickets.findIndex((ticket) => ticket.id === startId),
    ),
  );
  const touchStart = useRef<number | null>(null);
  const total = tickets.length;
  const ticket = tickets[Math.min(index, total - 1)];

  function go(step: number) {
    if (total < 2) return;
    setIndex((current) => (current + step + total) % total);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (total < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') go(-1);
      else if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'Home') setIndex(0);
      else if (event.key === 'End') setIndex(total - 1);
      else return;
      event.preventDefault();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  if (!ticket) return null;
  const seat = seatDescription(ticket);
  const parts = (
    [
      [t('customer:ticketDetail_section'), ticket.sectionLabel],
      [t('customer:ticketDetail_row'), ticket.rowLabel],
      [t('customer:ticketDetail_seat'), ticket.seatLabel],
    ] as const
  ).filter(([, value]) => value);

  return (
    <Dialog
      size="lg"
      title={eventTitle}
      description={t('wallet:viewer_hint')}
      onClose={onClose}
      footer={
        <Link className="wl-text-action" to={`/my-tickets/${encodeURIComponent(ticket.id)}`}>
          {t('wallet:viewer_details')}
        </Link>
      }
    >
      <div className="wl-viewer">
        <p className="wl-viewer-count" role="status" aria-live="polite">
          {t('wallet:viewer_position', { current: Math.min(index, total - 1) + 1, total })}
        </p>
        <div
          className="wl-viewer-stage"
          onTouchStart={(event) => {
            touchStart.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            touchStart.current = null;
            const end = event.changedTouches[0]?.clientX;
            if (start === null || end === undefined) return;
            if (end - start <= -SWIPE_DISTANCE) go(1);
            else if (end - start >= SWIPE_DISTANCE) go(-1);
          }}
        >
          {total > 1 ? (
            <IconButton
              label={t('wallet:viewer_previous')}
              icon={<ChevronLeft size={22} aria-hidden="true" />}
              onClick={() => go(-1)}
            />
          ) : null}
          <article className="wl-viewer-pass" key={ticket.id}>
            <header>
              <div>
                <span className="wl-viewer-type">{ticket.ticketTypeName}</span>
                {parts.length === 0 && seat ? <span>{seat}</span> : null}
              </div>
              <Badge tone={ticketStatusTones[ticket.status]}>
                {t(ticketStatusKeys[ticket.status])}
              </Badge>
            </header>
            {parts.length ? (
              <dl className="wl-viewer-seat">
                {parts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <div className="wl-viewer-qr">
              <QRCodeSVG
                value={ticket.qrCode}
                size={320}
                level="M"
                marginSize={2}
                bgColor="transparent"
                fgColor="currentColor"
                role="img"
                title={t('customer:myTicketsPage_ticketQrCodeFor', { arg1: eventTitle })}
              />
            </div>
            <p className="wl-viewer-code">
              <span className="sr-only">{t('customer:myTicketsPage_maVe')} </span>
              <Mono>{ticket.referenceCode || ticket.id}</Mono>
            </p>
          </article>
          {total > 1 ? (
            <IconButton
              label={t('wallet:viewer_next')}
              icon={<ChevronRight size={22} aria-hidden="true" />}
              onClick={() => go(1)}
            />
          ) : null}
        </div>
        {total > 1 ? (
          <ol className="wl-viewer-strip" aria-label={t('wallet:viewer_strip')}>
            {tickets.map((item, position) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={position === index ? 'true' : undefined}
                  aria-label={t('wallet:viewer_goTo', {
                    position: position + 1,
                    name: [item.ticketTypeName, seatDescription(item)].filter(Boolean).join(' · '),
                  })}
                  onClick={() => setIndex(position)}
                >
                  {position + 1}
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </Dialog>
  );
}
