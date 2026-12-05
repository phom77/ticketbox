import { CalendarDays } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, DateRangePopover, formatDateRange, SegmentedControl } from '../../components/ui';
import { usePeriodMessage } from './periodMessage';
import {
  periodError,
  periodPresets,
  presetOf,
  presetRange,
  type PeriodPreset,
} from './salesPeriod';

/**
 * Period choice for the report views: presets plus a custom range chosen in the calendar popover
 * ("presets"), or a single button that opens the popover ("range"). Dates are reporting-zone days, inclusive.
 */
export function ReportPeriodPicker({
  from,
  to,
  today,
  onApply,
  variant = 'presets',
  empty,
  invalid = false,
  extraValidate,
}: {
  from: string;
  to: string;
  today: string;
  onApply: (range: { from: string; to: string }) => void;
  variant?: 'presets' | 'range';
  /** Button label when the range variant has no period set. */
  empty?: string;
  /** The current range cannot be used, so the custom label is not shown as if it were valid. */
  invalid?: boolean;
  /** A further limit on the chosen range (for example a shorter maximum), as a message. */
  extraValidate?: (range: { from: string; to: string }) => string | undefined;
}) {
  const { t } = useTranslation();
  const message = usePeriodMessage();
  const preset = presetOf(from, to, today);
  const [custom, setCustom] = useState(preset === 'custom');
  const [picking, setPicking] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const showCustom = custom || picking || preset === 'custom';

  function choose(next: PeriodPreset) {
    if (next === 'custom') {
      setPicking(true);
      return;
    }
    setCustom(false);
    onApply(presetRange(next, today));
  }

  return (
    <div className="reports-period" ref={anchor}>
      {variant === 'presets' ? (
        <SegmentedControl
          label={t('operations-reports:salesPeriod')}
          value={showCustom ? 'custom' : preset}
          onChange={choose}
          options={periodPresets.map((option) => ({
            value: option,
            label:
              option === 'custom' && showCustom && !invalid
                ? formatDateRange({ from, to })
                : t(`operations-reports:salesPreset_${option}`),
          }))}
        />
      ) : (
        <Button
          icon={<CalendarDays size={16} aria-hidden="true" />}
          aria-haspopup="dialog"
          aria-expanded={picking}
          onClick={() => setPicking((open) => !open)}
        >
          {from && to && !invalid
            ? formatDateRange({ from, to })
            : (empty ?? t('operations-reports:salesPeriod'))}
        </Button>
      )}
      <DateRangePopover
        open={picking}
        anchorRef={anchor}
        value={{ from: from || today, to: to || today }}
        validate={(range) => {
          const failed = periodError(range.from, range.to);
          return failed ? message(failed) : extraValidate?.(range);
        }}
        onApply={(range) => {
          setCustom(true);
          setPicking(false);
          onApply(range);
        }}
        onCancel={() => setPicking(false)}
      />
    </div>
  );
}
