import { formatLanguage } from '../i18n';

export function dateFormatter(options: Intl.DateTimeFormatOptions) {
  return localeFormatter((locale) => new Intl.DateTimeFormat(locale, options));
}

export function numberFormatter(options?: Intl.NumberFormatOptions) {
  return localeFormatter((locale) => new Intl.NumberFormat(locale, options));
}

function localeFormatter<T>(create: (locale: string) => { format(value: T): string }) {
  let locale: string | undefined;
  let formatter: ReturnType<typeof create>;
  return {
    format(value: T) {
      const current = formatLanguage();
      if (locale !== current) {
        formatter = create(current);
        locale = current;
      }
      return formatter.format(value);
    },
  };
}

export const currency = numberFormatter({
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/**
 * Formats an amount in its own currency (ISO 4217 code from the API). Use this for every money value in
 * workspace UI; never assume VND or USD. Fraction digits follow the currency (VND has none).
 */
export function formatMoney(amount: number, currencyCode = 'VND') {
  const locale = formatLanguage();
  const key = `${locale}|${currencyCode}`;
  let formatter = moneyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode });
    moneyFormatters.set(key, formatter);
  }
  return formatter.format(amount);
}

export const compactNumber = numberFormatter({ notation: 'compact', maximumFractionDigits: 1 });

const compactMoneyFormatters = new Map<string, Intl.NumberFormat>();

/** A short amount for chart axes and tight labels ("₫4.6M"). Exact amounts still use formatMoney. */
export function formatCompactMoney(amount: number, currencyCode = 'VND') {
  const locale = formatLanguage();
  const key = `${locale}|${currencyCode}`;
  let formatter = compactMoneyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      notation: 'compact',
      maximumFractionDigits: 1,
    });
    compactMoneyFormatters.set(key, formatter);
  }
  return formatter.format(amount);
}

export const eventDate = dateFormatter({
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});
