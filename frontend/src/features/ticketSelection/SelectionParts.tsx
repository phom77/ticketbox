import type { ReactNode } from 'react';
import { Button, StickyActionBar } from '../../components/audience';
import { ArrowRight, Minus, Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AllInPriceNote } from '../price/AllInPrice';
import { formatPrice } from '../price/price';
import { stepperReason, stockLevel, type OfferRow } from './selection';

/** The one map filter kept on the page: show only accessible seats. */
export function AccessibleToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t } = useTranslation('customer');
  return (
    <div className="ts-toolbar">
      <label className="ts-check">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        {t('performances:accessibleOnly')}
      </label>
    </div>
  );
}

export function Legend({ seats }: { seats?: boolean }) {
  const { t } = useTranslation('customer');
  const items: Array<[string, string]> = [
    ['selected', t('customer:ticketSelection_legendSelected')],
    ['available', t('customer:ticketSelection_legendAvailable')],
    ['few', t('customer:ticketSelection_legendFew')],
    ...(seats
      ? ([['pending', t('customer:ticketSelection_pendingState')]] as Array<[string, string]>)
      : []),
    ['sold', t('customer:ticketSelection_legendSold')],
    ...(seats
      ? ([
          ['accessible', t('customer:ticketSelection_legendAccessible')],
          ['restricted', t('customer:ticketSelection_legendRestricted')],
        ] as Array<[string, string]>)
      : []),
  ];
  return (
    <ul className="ts-legend" aria-label={t('customer:ticketSelection_legend')}>
      {items.map(([kind, label]) => (
        <li key={kind}>
          <span className="ts-swatch" data-kind={kind} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

export function Stepper({
  row,
  quantity,
  busy,
  onAdd,
  onRemove,
  addLabel,
  removeLabel,
}: {
  row: Pick<OfferRow, 'offerName' | 'available' | 'maxPerAccount' | 'minPerOrder'>;
  addLabel?: string;
  removeLabel?: string;
  quantity: number;
  busy: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('customer');
  const addReason = stepperReason(row, quantity, 'add');
  const canAdd = !busy && addReason === null;
  const canRemove = !busy && quantity > 0;
  const reason =
    addReason === 'soldOut'
      ? t('customer:ticketSelection_reasonSoldOut')
      : addReason === 'limit'
        ? t('customer:ticketSelection_reasonLimit', { count: row.maxPerAccount ?? 0 })
        : addReason === 'minimum'
          ? t('customer:ticketSelection_reasonMinimum', { count: row.minPerOrder ?? 1 })
          : null;
  return (
    <div className="ts-stepper">
      <div className="ts-stepper-controls" aria-busy={busy}>
        <button
          type="button"
          aria-label={removeLabel ?? t('performances:removeOne', { offer: row.offerName })}
          aria-disabled={!canRemove}
          onClick={() => canRemove && onRemove()}
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <output aria-live="polite">{quantity}</output>
        <button
          type="button"
          aria-label={addLabel ?? t('performances:addOne', { offer: row.offerName })}
          aria-disabled={!canAdd}
          onClick={() => canAdd && onAdd()}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      {reason ? (
        <small className="ts-reason">{reason}</small>
      ) : row.maxPerAccount != null ? (
        <small>{t('customer:ticketSelection_maxPerAccount', { count: row.maxPerAccount })}</small>
      ) : null}
    </div>
  );
}

export function OfferRowView({
  row,
  selected,
  children,
  note,
}: {
  row: OfferRow;
  selected: boolean;
  children: ReactNode;
  /** Feedback shown on its own line across the card, so it never overlaps the row text. */
  note?: ReactNode;
}) {
  const { t } = useTranslation('customer');
  const level = stockLevel(row.available);
  return (
    <li className="ts-row" data-selected={selected} data-stock={level}>
      <div className="ts-row-info">
        <strong>{row.sectionLabel}</strong>
        {row.offerName !== row.sectionLabel ? <span>{row.offerName}</span> : null}
        {row.description ? <span className="ts-row-description">{row.description}</span> : null}
        <span className="ts-row-price">{formatPrice(row.price, row.currency)}</span>
        {(row.minPerOrder ?? 1) > 1 ? (
          <span className="ts-row-minimum">
            {t('customer:ticketSelection_minPerOrder', { count: row.minPerOrder })}
          </span>
        ) : null}
        <span className="ts-row-stock" data-stock={level}>
          {level === 'sold'
            ? t('customer:ticketSelection_soldOut')
            : level === 'few'
              ? t('customer:ticketSelection_fewLeft', { count: row.available })
              : t('customer:ticketSelection_available', { count: row.available })}
        </span>
      </div>
      <div className="ts-row-action">{children}</div>
      {note ? <div className="ts-row-note">{note}</div> : null}
    </li>
  );
}

export type SummaryItem = {
  key: string;
  title: string;
  detail: string;
  price: number;
  currency?: string | null;
  onRemove?: () => void;
};

export function SelectionSummary({
  items,
  total,
  currency,
  wanted,
  held,
  heldUntil,
  busy,
  continueDisabled,
  onContinue,
  onLeave,
  leaving,
  notice,
  closed,
}: {
  items: SummaryItem[];
  total: number | null;
  currency?: string | null;
  wanted: number;
  held: number;
  heldUntil?: string | null;
  busy: boolean;
  continueDisabled: boolean;
  onContinue: () => void;
  onLeave: () => void;
  leaving: boolean;
  notice?: ReactNode;
  /** Sales are closed for this show: explain it and offer the way back, with no total or Continue. */
  closed?: { title: string; body: string; backLabel: string };
}) {
  const { t } = useTranslation('customer');
  if (closed && items.length === 0)
    return (
      <aside className="ts-summary ts-card" aria-label={t('customer:ticketSelection_summary')}>
        {/* The reason is already stated once in the ticket list; here only the way back. */}
        <Button variant="secondary" disabled={leaving} onClick={onLeave}>
          {closed.backLabel}
        </Button>
      </aside>
    );
  return (
    <aside
      className="ts-summary ts-card"
      aria-label={t('customer:ticketSelection_summary')}
      aria-busy={busy}
    >
      <div className="ts-summary-head">
        <h2>{t('customer:ticketSelection_summary')}</h2>
        {wanted > 1 ? (
          <p className="ts-wanted" role="status">
            {t('customer:ticketSelection_wantedProgress', { held, wanted })}
          </p>
        ) : null}
      </div>
      {heldUntil ? (
        <p className="ts-held-until">
          {t('customer:ticketSelection_heldUntil', { time: heldUntil })}
        </p>
      ) : null}
      {items.length ? (
        <ul className="ts-held">
          {items.map((item) => (
            <li key={item.key}>
              <div>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </div>
              <span className="ts-held-price">
                {formatPrice(item.price, item.currency ?? currency)}
              </span>
              {item.onRemove ? (
                <button
                  type="button"
                  className="ts-remove"
                  disabled={busy || leaving}
                  aria-label={t('customer:ticketSelection_removeItem', {
                    item: item.title + ' ' + item.detail,
                  })}
                  title={t('performances:remove')}
                  onClick={item.onRemove}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ts-empty">{t('customer:ticketSelection_nothingHeld')}</p>
      )}
      {notice}
      <StickyActionBar
        label={t('customer:ticketSelection_ticketCount', { count: held })}
        total={
          total == null
            ? t('customer:ticketSelection_totalUnavailable')
            : formatPrice(total, currency)
        }
        note={<AllInPriceNote />}
      >
        <Button
          variant="primary"
          iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          disabled={continueDisabled}
          onClick={onContinue}
        >
          {t('customer:ticketSelection_continue')}
        </Button>
      </StickyActionBar>
      <Button variant="ghost" disabled={leaving} onClick={onLeave}>
        {t(leaving ? 'ticketSelection_leaving' : 'ticketSelection_leave')}
      </Button>
    </aside>
  );
}
