import { Moon, Sun } from 'lucide-react';
import { forwardRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** The ticketbox wordmark: lowercase, bold display face, no mark. */
export function AudWordmark({ to = '/', label }: { to?: string; label: string }) {
  return (
    <Link className="aud-wordmark" to={to} aria-label={label}>
      ticketbox
    </Link>
  );
}

/** The thin black strip above the header: language and links on the left, links and theme on the right. */
export function AudUtilityStrip({ start, end }: { start?: ReactNode; end?: ReactNode }) {
  return (
    <div className="aud-strip">
      <div className="aud-strip-inner">
        <div className="aud-strip-group">{start}</div>
        <div className="aud-strip-group">{end}</div>
      </div>
    </div>
  );
}

/** The light/dark switch used in the strip and in the minimal bars. The caller owns the preference. */
export function AudThemeToggle({
  dark,
  label,
  onToggle,
  className,
}: {
  dark: boolean;
  label: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={['aud-theme-toggle', className].filter(Boolean).join(' ')}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}

/**
 * The cobalt header: wordmark and category navigation on the left, account and actions on the right,
 * and the segmented search bar on its own row below.
 */
export const AudHeader = forwardRef<
  HTMLDivElement,
  {
    brand: ReactNode;
    nav?: ReactNode;
    actions?: ReactNode;
    search?: ReactNode;
  }
>(function AudHeader({ brand, nav, actions, search }, ref) {
  return (
    <div className="aud-header" ref={ref}>
      <div className="aud-header-inner">
        <div className="aud-header-row">
          <div className="aud-header-start">
            {brand}
            {nav}
          </div>
          <div className="aud-header-actions">{actions}</div>
        </div>
        {search}
      </div>
    </div>
  );
});

/** The page banner: the utility strip and the cobalt header together form one landmark. */
export function AudMasthead({ children }: { children: ReactNode }) {
  return <header className="aud-masthead">{children}</header>;
}

/**
 * The minimal cobalt bar of sign-in, registration and the booking steps: wordmark on the left, an
 * optional centred title, and language and theme controls on the right.
 */
export function AudBar({
  brand,
  title,
  actions,
  width = 'page',
  as: Root = 'header',
  tone,
  middle,
}: {
  brand: ReactNode;
  title?: ReactNode;
  actions?: ReactNode;
  /** A black bar for the dark waiting-room stage; the default is cobalt. */
  tone?: 'dark';
  /** Content between the wordmark and the actions (the booking steps portal into it). */
  middle?: ReactNode;
  width?: 'page' | 'checkout';
  /** The booking steps use a plain div so they stay free of the page banner landmark. */
  as?: 'header' | 'div';
}) {
  return (
    <Root className="aud-bar" data-width={width} data-tone={tone}>
      <div className="aud-bar-inner">
        {brand}
        {title ? <span className="aud-bar-title">{title}</span> : null}
        {middle}
        <div className="aud-bar-actions">{actions}</div>
      </div>
    </Root>
  );
}

/** The dark footer: wordmark and copyright on the left, links on the right. */
export function AudFooter({
  brand,
  legal,
  links,
  label,
}: {
  brand: ReactNode;
  legal: ReactNode;
  links?: ReactNode;
  /** Accessible name of the footer navigation. */
  label: string;
}) {
  return (
    <footer className="aud-footer">
      <div className="aud-footer-inner">
        <div className="aud-footer-brand">
          {brand}
          <p>{legal}</p>
        </div>
        {links ? (
          <nav aria-label={label}>
            <ul className="aud-footer-links">{links}</ul>
          </nav>
        ) : null}
      </div>
    </footer>
  );
}
