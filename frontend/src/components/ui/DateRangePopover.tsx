import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CalendarGrid } from '../date/CalendarGrid';
import '../date/date-picker.css';
import { formatLanguage } from '../../i18n';
import { Button } from './Button';
import { usePortalTarget } from './portal';

import { formatDateRange, type DateRange } from './dateRange';

const GAP = 8;
const MARGIN = 8;

type Props = {
  open: boolean;
  /** The control the popover hangs from; it is placed below it, or above when there is no room. */
  anchorRef: RefObject<HTMLElement | null>;
  value: DateRange;
  /** Returns a message when the draft range cannot be applied; Apply stays disabled meanwhile. */
  validate?: (range: DateRange) => string | undefined;
  onApply: (range: DateRange) => void;
  onCancel: () => void;
};

/**
 * A date-range popover: a From and a To calendar with Apply and Cancel. Each calendar is the keyboard-operable
 * date grid (arrows, Page Up/Down); choosing a start after the end moves the end, and the reverse. Escape and an
 * outside press cancel, and focus returns to where it was.
 */
export function DateRangePopover(props: Props) {
  return props.open ? <RangePanel {...props} /> : null;
}

function RangePanel({ anchorRef, value, validate, onApply, onCancel }: Props) {
  const { t } = useTranslation('ui');
  const target = usePortalTarget();
  const locale = formatLanguage();
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Element | null>(document.activeElement);
  const [draft, setDraft] = useState<DateRange>(value);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const problem = validate?.(draft);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const box = panel.current?.getBoundingClientRect();
      if (!anchor || !box) return;
      let top = anchor.bottom + GAP;
      if (top + box.height > window.innerHeight - MARGIN && anchor.top - GAP - box.height >= MARGIN)
        top = anchor.top - GAP - box.height;
      top = Math.max(MARGIN, Math.min(top, window.innerHeight - MARGIN - box.height));
      const left = Math.max(MARGIN, Math.min(anchor.left, window.innerWidth - MARGIN - box.width));
      setPosition({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorRef]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      const node = event.target as Node;
      if (!panel.current?.contains(node) && !anchorRef.current?.contains(node)) cancel.current();
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [anchorRef]);

  // The panel is hidden until placed, so focus moves into it (the From day) once it is visible.
  const placed = position !== null;
  useEffect(() => {
    if (placed) panel.current?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
  }, [placed]);

  useEffect(() => {
    const previous = returnTo.current;
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  return createPortal(
    <div
      ref={panel}
      className="tb-popover tb-range-popover"
      role="dialog"
      aria-label={t('ui:dateRange_title')}
      style={{ position: 'fixed', ...position, visibility: position ? 'visible' : 'hidden' }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="tb-range-calendars">
        <div className="tb-range-calendar" role="group" aria-label={t('ui:dateRange_from')}>
          <span className="tb-range-label" aria-hidden="true">
            {t('ui:dateRange_from')}
          </span>
          <CalendarGrid
            label={t('ui:dateRange_from')}
            locale={locale}
            selected={[draft.from]}
            initialDate={draft.from}
            onSelect={(day) => setDraft({ from: day, to: draft.to < day ? day : draft.to })}
            onEscape={onCancel}
          />
        </div>
        <div className="tb-range-calendar" role="group" aria-label={t('ui:dateRange_to')}>
          <span className="tb-range-label" aria-hidden="true">
            {t('ui:dateRange_to')}
          </span>
          <CalendarGrid
            label={t('ui:dateRange_to')}
            locale={locale}
            selected={[draft.to]}
            initialDate={draft.to}
            onSelect={(day) => setDraft({ from: draft.from > day ? day : draft.from, to: day })}
            onEscape={onCancel}
          />
        </div>
      </div>
      <div className="tb-range-footer">
        <p className="tb-range-summary" role="status" data-invalid={problem ? '' : undefined}>
          {problem ?? formatDateRange(draft, locale)}
        </p>
        <div className="tb-range-actions">
          <Button size="sm" onClick={onCancel}>
            {t('ui:dateRange_cancel')}
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={Boolean(problem)}
            onClick={() => onApply(draft)}
          >
            {t('ui:dateRange_apply')}
          </Button>
        </div>
      </div>
    </div>,
    target,
  );
}
