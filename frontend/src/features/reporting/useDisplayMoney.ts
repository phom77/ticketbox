import { useEffect, useMemo, useState } from 'react';
import { getUsdRate, type UsdRate } from '../../api/sales';
import { getOrganizationProfile, type ReportingCurrency } from '../../api/organizationProfile';
import { useOrganization } from '../organizations/OrganizationProvider';
import { money, usd } from './salesFormat';

export type DisplayMoney = {
  /** What the organization chose in Settings. */
  chosen: ReportingCurrency;
  /** What is actually shown: USD only when a rate is available. */
  currency: ReportingCurrency;
  rate?: UsdRate;
  /** USD is chosen but the platform has not set a rate, so amounts stay in VND. */
  rateMissing: boolean;
  /** A stored VND amount in the display currency. Converted amounts carry a leading "≈". */
  format: (vnd: number) => string;
  /** A stored VND amount as a number of display-currency units, for charts. */
  convert: (vnd: number) => number;
  /** Format an already converted amount. */
  formatConverted: (amount: number) => string;
};

/**
 * The organization's report display currency and the USD rate. Reads Identity's profile and Ticketing's rate once per
 * mount and falls back to VND on any failure, because the stored amounts are always VND.
 */
export function useDisplayMoney(): DisplayMoney {
  const organizationId = useOrganization()?.selected?.id;
  const [state, setState] = useState<{ chosen: ReportingCurrency; rate?: UsdRate }>({
    chosen: 'VND',
  });
  useEffect(() => {
    if (!organizationId) return;
    const controller = new AbortController();
    (async () => {
      try {
        const profile = await getOrganizationProfile(organizationId, controller.signal);
        if (profile?.reportingCurrency !== 'USD') return setState({ chosen: 'VND' });
        const rate = await getUsdRate(controller.signal).catch(() => undefined);
        if (!controller.signal.aborted) setState({ chosen: 'USD', rate });
      } catch {
        if (!controller.signal.aborted) setState({ chosen: 'VND' });
      }
    })();
    return () => controller.abort();
  }, [organizationId]);
  return useMemo(() => {
    const converting = state.chosen === 'USD' && !!state.rate;
    const rate = state.rate;
    return {
      chosen: state.chosen,
      currency: converting ? 'USD' : 'VND',
      rate: converting ? rate : undefined,
      rateMissing: state.chosen === 'USD' && !state.rate,
      convert: (vnd: number) => (converting && rate ? vnd / rate.vndPerUsd : vnd),
      formatConverted: (amount: number) => (converting ? usd.format(amount) : money.format(amount)),
      format: (vnd: number) =>
        converting && rate ? `≈ ${usd.format(vnd / rate.vndPerUsd)}` : money.format(vnd),
    };
  }, [state]);
}
