import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import { api } from '../../api/client';
import type { PaymentProvider } from '../../api/orders';
import { useAuth } from '../../features/auth/AuthContext';
import { useBuyerLinks } from '../../features/ticket/buyerInformation';
import { Callout, Card, OptionCardGroup } from '../../components/audience';

const providerNames: Record<PaymentProvider, string> = {
  MOCK: 'Demo',
  VNPAY: 'VNPAY',
  MOMO: 'MoMo',
};

const providerName = (provider: PaymentProvider) => providerNames[provider];

/** A simple text mark for a payment provider; no external image is loaded. */
export function ProviderMark({ provider }: { provider: PaymentProvider }) {
  const text = provider === 'VNPAY' ? 'VNPAY' : provider === 'MOMO' ? 'mo' : 'TB';
  return (
    <span className="co-provider-mark" data-provider={provider} aria-hidden="true">
      {text}
    </span>
  );
}

export type PaymentChoice = { value: PaymentProvider; title: string; copy: string };

/** The real payment providers as one radio group of cards; a provider with an existing attempt is locked. */
export function PaymentMethodCards({
  options,
  selected,
  locked,
  disabled,
  label,
  onSelect,
}: {
  options: PaymentChoice[];
  selected: PaymentProvider | null;
  locked: PaymentProvider | null;
  disabled: boolean;
  label: string;
  onSelect: (provider: PaymentProvider) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <OptionCardGroup
        label={label}
        value={selected}
        onChange={onSelect}
        columns={1}
        options={options.map((option) => ({
          value: option.value,
          title: option.title,
          description: option.copy,
          icon: <ProviderMark provider={option.value} />,
          disabled: disabled || (locked !== null && option.value !== locked),
        }))}
      />
      {selected && selected !== 'MOCK' && (
        <p className="co-note">
          {t('customer:checkout2_redirectNote', { provider: providerName(selected) })}
        </p>
      )}
      {locked && <p className="co-note">{t('customer:checkout2_lockedNote')}</p>}
    </>
  );
}

type PhoneState =
  | { status: 'loading' }
  | { status: 'ready'; phone: string | null }
  | { status: 'error' };

function useProfilePhone(): PhoneState {
  const [state, setState] = useState<PhoneState>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<unknown, { phone: string | null }>('/api/users/me/profile', {
        signal: controller.signal,
      })
      .then((profile) => {
        if (!controller.signal.aborted) setState({ status: 'ready', phone: profile.phone });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, []);
  return state;
}

/** Where the tickets go: the account email and phone, edited in the account page. */
export function ContactSection() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const phone = useProfilePhone();
  return (
    <Card title={t('purchase:checkoutDeliveryTitle')} className="co-card">
      <dl className="co-contact">
        <div>
          <dt>
            <Mail size={18} aria-hidden="true" />
            {t('customer:checkout2_email')}
          </dt>
          <dd>{user?.email}</dd>
        </div>
        <div>
          <dt>
            <Phone size={18} aria-hidden="true" />
            {t('customer:checkout2_phone')}
          </dt>
          <dd>
            {phone.status === 'loading'
              ? t('customer:checkout2_phoneLoading')
              : phone.status === 'error'
                ? t('customer:checkout2_phoneError')
                : (phone.phone ?? t('customer:checkout2_phoneMissing'))}
          </dd>
        </div>
      </dl>
      <p className="co-note">{t('purchase:checkoutDeliveryNote')}</p>
      <p className="co-note">
        {t('customer:checkout2_ticketsSentTo', { email: user?.email ?? '' })}{' '}
        <Link to="/profile">{t('customer:checkout2_editInAccount')}</Link>
      </p>
    </Card>
  );
}

/** The refund policy the organizer wrote for the event, or a plain statement that there is none. */
export function RefundPolicySection({ policy }: { policy: string | null }) {
  const { t } = useTranslation();
  return (
    <Card title={t('purchase:checkoutRefundTitle')} className="co-card">
      {policy ? (
        <p className="co-policy">{policy}</p>
      ) : (
        <p className="co-note">{t('purchase:checkoutRefundNone')}</p>
      )}
    </Card>
  );
}

/** Terms acceptance; rendered only when a terms URL is configured. */
export function TermsConsent({
  accepted,
  invalid,
  onChange,
}: {
  accepted: boolean;
  invalid: boolean;
  onChange: (accepted: boolean) => void;
}) {
  const { t } = useTranslation();
  const { termsUrl } = useBuyerLinks();
  if (!termsUrl) return null;
  return (
    <div className="co-terms">
      <label>
        <input
          type="checkbox"
          checked={accepted}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'checkout-terms-error' : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>
          {t('customer:checkout2_termsPrefix')}{' '}
          <a href={termsUrl} target="_blank" rel="noreferrer">
            {t('shared:buyerInformation_dieuKienMuaVaHoanVe')}
          </a>
        </span>
      </label>
      {invalid && (
        <p id="checkout-terms-error" role="alert" className="co-field-error">
          {t('customer:checkout2_termsRequired')}
        </p>
      )}
    </div>
  );
}

export function PaymentFailedBanner({
  provider,
  children,
}: {
  provider: PaymentProvider | null;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Callout
      tone="danger"
      role="alert"
      title={t('customer:checkout2_failedTitle')}
      description={
        provider
          ? t('customer:checkout2_failedBody', { provider: providerName(provider) })
          : t('customer:checkout2_failedBodyGeneric')
      }
      actions={children}
    />
  );
}
