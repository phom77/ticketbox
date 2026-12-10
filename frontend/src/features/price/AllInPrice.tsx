import { useTranslation } from 'react-i18next';
import { formatPrice } from './price';

/** "From ₫X" for the lowest all-in price of a set of tickets. */
export function PriceFrom({
  amount,
  currency,
  className,
}: {
  amount: number;
  /** ISO 4217 code; VND when the payload omits it. */
  currency?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <span className={['price-from', className].filter(Boolean).join(' ')}>
      {t('shared:price_from', { price: formatPrice(amount, currency) })}
    </span>
  );
}

/** States the all-in price convention next to a price or total. */
export function AllInPriceNote({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <p className={['all-in-price-note', className].filter(Boolean).join(' ')}>
      {t('shared:price_feesIncluded')}
    </p>
  );
}
