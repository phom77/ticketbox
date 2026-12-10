import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';

/** Previous / next with the current position between them, for numbered result pages. */
export function Pagination({
  page,
  pageCount,
  onChange,
  label,
  previousLabel,
  nextLabel,
  status,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  /** Accessible name of the navigation landmark. */
  label: string;
  previousLabel: string;
  nextLabel: string;
  /** Visible text between the buttons, for example "Page 2 of 5". */
  status: ReactNode;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav className="aud-pagination" aria-label={label}>
      <Button
        icon={<ChevronLeft size={16} aria-hidden="true" />}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {previousLabel}
      </Button>
      <span aria-live="polite">{status}</span>
      <Button
        iconEnd={<ChevronRight size={16} aria-hidden="true" />}
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
      >
        {nextLabel}
      </Button>
    </nav>
  );
}

/** One button that appends the next batch of results. */
export function LoadMore({
  onClick,
  loading = false,
  children,
}: {
  onClick: () => void;
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="aud-load-more">
      <Button onClick={onClick} loading={loading}>
        {children}
      </Button>
    </div>
  );
}
