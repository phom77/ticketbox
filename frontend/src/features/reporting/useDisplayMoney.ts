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
  /** USD is chosen and the platform has not set a rate, so amounts stay in VND. */
  rateMissing: boolean;
  /** USD is chosen but the rate could not be loaded, so amounts stay in VND. */
  rateError: boolean;
  /** A stored VND amount in the display currency. Converted amounts carry a leading "≈". */
  format: (vnd: number) => string;
  /** A stored VND amount as a number of display-currency units, for charts. */
  convert: (vnd: number) => number;
  /** Format an already converted amount, without the "≈" sign. */
  formatConverted: (amount: number) => string;
};

type Loaded = { chosen: ReportingCurrency; rate?: UsdRate; rateError: boolean };

type Entry = { load: Promise<Loaded>; users: number };
const cache = new Map<string, Entry>();

/** Forget what was read, for example after Settings changed the currency. Mounted views keep their own copy. */
export function resetDisplayMoney() {
  cache.clear();
}

async function read(organizationId: string): Promise<Loaded> {
  const profile = await getOrganizationProfile(organizationId);
  if (profile?.reportingCurrency !== 'USD') return { chosen: 'VND', rateError: false };
  try {
    return { chosen: 'USD', rate: await getUsdRate(), rateError: false };
  } catch {
    return { chosen: 'USD', rateError: true };
  }
}

/**
 * Views mounted together share one read per organization. The read is dropped when the last of them unmounts, so a
 * later visit sees current settings, and failures are never kept.
 */
function acquire(organizationId: string): { load: Promise<Loaded>; release: () => void } {
  let entry = cache.get(organizationId);
  if (!entry) {
    const created: Entry = { load: read(organizationId), users: 0 };
    created.load.catch(() => {
      if (cache.get(organizationId) === created) cache.delete(organizationId);
    });
    cache.set(organizationId, created);
    entry = created;
  }
  const held = entry;
  held.users += 1;
  return {
    load: held.load,
    release: () => {
      held.users -= 1;
      if (held.users <= 0 && cache.get(organizationId) === held) cache.delete(organizationId);
    },
  };
}

/**
 * The organization's report display currency and the USD rate. Reads Identity's profile and Ticketing's rate once
 * per organization and falls back to VND on any failure, because the stored amounts are always VND.
 */
export function useDisplayMoney(): DisplayMoney {
  const organizationId = useOrganization()?.selected?.id;
  const [state, setState] = useState<Loaded>({ chosen: 'VND', rateError: false });
  useEffect(() => {
    if (!organizationId) return;
    let current = true;
    const { load, release } = acquire(organizationId);
    load.then(
      (loaded) => {
        if (current) setState(loaded);
      },
      () => {
        if (current) setState({ chosen: 'VND', rateError: false });
      },
    );
    return () => {
      current = false;
      release();
    };
  }, [organizationId]);
  return useMemo(() => {
    const rate = state.chosen === 'USD' ? state.rate : undefined;
    return {
      chosen: state.chosen,
      currency: rate ? 'USD' : 'VND',
      rate,
      rateMissing: state.chosen === 'USD' && !state.rate && !state.rateError,
      rateError: state.chosen === 'USD' && !state.rate && state.rateError,
      convert: (vnd: number) => (rate ? vnd / rate.vndPerUsd : vnd),
      formatConverted: (amount: number) => (rate ? usd.format(amount) : money.format(amount)),
      format: (vnd: number) => (rate ? `≈ ${usd.format(vnd / rate.vndPerUsd)}` : money.format(vnd)),
    };
  }, [state]);
}

/** Platform views are always in VND, the currency amounts are stored in. */
export const vndDisplay: DisplayMoney = {
  chosen: 'VND',
  currency: 'VND',
  rateMissing: false,
  rateError: false,
  convert: (vnd) => vnd,
  format: (vnd) => money.format(vnd),
  formatConverted: (amount) => money.format(amount),
};
