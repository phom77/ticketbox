import { Info } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const margin = 8;

/**
 * A small info button whose text opens on hover, focus or click. Click toggles it, Escape or a click elsewhere closes
 * it, and the text is nudged to stay inside the viewport. The text is also the button's description.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      if (event instanceof MouseEvent && root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', close);
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('mousedown', close);
    };
  }, [open]);

  // Measure after each show (hover, focus or click) and keep the box inside the viewport.
  const place = () => {
    const element = text.current;
    if (!element) return;
    const box = element.getBoundingClientRect();
    const current = shift;
    const left = box.left - current;
    const right = box.right - current;
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    let next = 0;
    if (left < margin) next = margin - left;
    else if (right > viewport - margin) next = viewport - margin - right;
    if (next !== current) setShift(next);
  };
  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <span
      ref={root}
      className={open ? 'info-tip is-open' : 'info-tip'}
      onMouseEnter={place}
      onFocus={place}
    >
      <button
        type="button"
        className="info-tip-button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            (event.currentTarget as HTMLElement).blur();
          }
        }}
      >
        <Info size={14} aria-hidden />
      </button>
      <span
        ref={text}
        role="tooltip"
        id={id}
        className="info-tip-text"
        style={{ translate: `${shift}px 0` }}
      >
        {children}
      </span>
    </span>
  );
}
