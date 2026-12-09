import type { ReactNode } from 'react';
import { PurchaseProgress, type PurchaseStep } from '../../components/ui/PurchaseProgress';
import { PosterFallback } from '../../components/ui/PosterFallback';
import './BookingHeader.css';

/**
 * The compact header of every booking step: the event (poster, title, date and venue), the four-step
 * progress and, where the step has one, the single deadline. The title is the page heading unless
 * `titleAs="p"` hands that role to the page's own heading.
 */
export function BookingHeader({
  title,
  meta,
  posterUrl,
  step,
  back,
  timer,
  sticky = false,
  titleAs: Title = 'h1',
  showPoster = true,
  className,
}: {
  title: string;
  /** Date and venue line. */
  meta?: ReactNode;
  posterUrl?: string | null;
  step: PurchaseStep;
  /** A back link or button shown above the event. */
  back?: ReactNode;
  /** A HoldTimer (the one deadline of the step). */
  timer?: ReactNode;
  /** Keep the header under the top of the viewport while the page scrolls (ticket selection). */
  sticky?: boolean;
  titleAs?: 'h1' | 'p';
  showPoster?: boolean;
  className?: string;
}) {
  return (
    <header
      className={['booking-header', className].filter(Boolean).join(' ')}
      data-sticky={sticky || undefined}
    >
      {back ? <div className="booking-header-back">{back}</div> : null}
      <div className="booking-header-event">
        {showPoster ? (
          <span className="booking-header-poster">
            {posterUrl ? <img src={posterUrl} alt="" /> : <PosterFallback title={title} />}
          </span>
        ) : null}
        <div className="booking-header-text">
          <Title className="booking-header-title">{title}</Title>
          {meta ? <p className="booking-header-meta">{meta}</p> : null}
        </div>
        {timer ? <div className="booking-header-timer">{timer}</div> : null}
      </div>
      <PurchaseProgress current={step} />
    </header>
  );
}
