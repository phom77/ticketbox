import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { translate } from '../../i18n';

/** The workspace wordmark with its mark. The audience uses AudWordmark instead. */
export function Logo({
  to = '/',
  label = translate('shared:publicLayout_trangChuTicketbox'),
}: {
  to?: string;
  label?: string;
}) {
  useTranslation();
  return (
    <Link className="logo" to={to} aria-label={label}>
      <span className="logo-mark" aria-hidden="true">
        T
      </span>
      <span>
        ticket<span>box</span>
      </span>
    </Link>
  );
}
