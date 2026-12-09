import { translate } from '../i18n';
import { useTranslation } from 'react-i18next';
import { buyerInformationLinks as build, useBuyerLinks } from '../features/ticket/buyerInformation';
import './BuyerInformationLinks.css';

export function BuyerInformationLinks() {
  useTranslation();
  const buyerInformationLinks = build(useBuyerLinks());
  if (!buyerInformationLinks.length) return null;
  return (
    <nav
      className="buyer-information-links"
      aria-label={translate('shared:buyerInformationLinks_hoTroVaDieuKienMuaVe')}
    >
      {buyerInformationLinks.map(({ label, url }) => (
        <a key={label} href={url} target="_blank" rel="noreferrer">
          {translate(label)}
        </a>
      ))}
    </nav>
  );
}
