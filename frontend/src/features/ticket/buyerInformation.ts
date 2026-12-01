import { useEffect, useState } from 'react';
import { getSiteSettings } from '../../api/businessSettings';
import { configuredHttpsUrl } from '../../config/configuredHttpsUrl';

export type BuyerLinks = { supportUrl: string | null; termsUrl: string | null };

/** Build-time values, used until the platform setting arrives and whenever it is unset or unreachable. */
const fallback: BuyerLinks = {
  supportUrl: configuredHttpsUrl(import.meta.env.VITE_SUPPORT_URL),
  termsUrl: configuredHttpsUrl(import.meta.env.VITE_TERMS_URL),
};

let loaded: BuyerLinks | undefined;
let pending: Promise<BuyerLinks> | undefined;

function loadBuyerLinks() {
  pending ??= getSiteSettings().then(
    (site) => {
      loaded = {
        supportUrl: configuredHttpsUrl(site.supportUrl) ?? fallback.supportUrl,
        termsUrl: configuredHttpsUrl(site.termsUrl) ?? fallback.termsUrl,
      };
      return loaded;
    },
    () => {
      // Keep the fallback for this page view and ask again on the next load.
      pending = undefined;
      return fallback;
    },
  );
  return pending;
}

/** Support and terms links from the platform's site settings, with the build-time values as fallback. */
export function useBuyerLinks(): BuyerLinks {
  const [links, setLinks] = useState<BuyerLinks>(loaded ?? fallback);
  useEffect(() => {
    let active = true;
    void loadBuyerLinks().then((next) => {
      if (active) setLinks(next);
    });
    return () => {
      active = false;
    };
  }, []);
  return links;
}

export const buyerInformationLabels = {
  support: 'shared:buyerInformation_hoTroTicketbox',
  terms: 'shared:buyerInformation_dieuKienMuaVaHoanVe',
} as const;

export function buyerInformationLinks(links: BuyerLinks) {
  return [
    { label: buyerInformationLabels.support, url: links.supportUrl },
    { label: buyerInformationLabels.terms, url: links.termsUrl },
  ].flatMap(({ label, url }) => (url ? [{ label, url }] : []));
}
