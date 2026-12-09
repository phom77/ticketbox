import type { ReactNode } from 'react';
import { BarSlot, PurchaseProgress, type PurchaseStep } from '../../components/audience';
import './BookingHeader.css';

/**
 * The header of a booking step. `stage` (waiting room) is the event banner and four-dot progress on
 * the dark stage. `bar` (ticket selection) and `title` (checkout, payment result, confirmation) portal
 * into the cobalt bar: the event with the three steps, or just the page title, plus the single deadline.
 * The title is the page heading unless `titleAs="p"` hands that role to the page's own heading.
 */
export function BookingHeader({
  title,
  meta,
  posterUrl,
  step,
  timer,
  variant = 'bar',
  titleAs: Title = 'h1',
  className,
}: {
  title: string;
  /** Date and venue line. */
  meta?: ReactNode;
  /** The event image shown on the right of the waiting-room banner. */
  posterUrl?: string | null;
  step?: PurchaseStep;
  /** A HoldTimer (the one deadline of the step). */
  timer?: ReactNode;
  variant?: 'stage' | 'bar' | 'title';
  titleAs?: 'h1' | 'p';
  className?: string;
}) {
  if (variant === 'stage') {
    return (
      <header className={['booking-stage', className].filter(Boolean).join(' ')}>
        <div className="booking-stage-banner">
          <div className="booking-stage-text">
            <Title className="booking-stage-title">{title}</Title>
            {meta ? <p className="booking-stage-meta">{meta}</p> : null}
          </div>
          {posterUrl ? (
            <div className="booking-stage-poster">
              <img src={posterUrl} alt="" />
            </div>
          ) : null}
        </div>
        {step ? <PurchaseProgress current={step} variant="dots" /> : null}
      </header>
    );
  }

  return (
    <BarSlot>
      {variant === 'bar' ? (
        <>
          <div className="booking-bar-event">
            <Title className="booking-bar-title">{title}</Title>
            {meta ? <p className="booking-bar-meta">{meta}</p> : null}
          </div>
          {step ? <PurchaseProgress current={step} variant="bar" /> : null}
        </>
      ) : (
        <Title className="booking-bar-heading">{title}</Title>
      )}
      {timer ? <div className="booking-bar-timer">{timer}</div> : null}
    </BarSlot>
  );
}
