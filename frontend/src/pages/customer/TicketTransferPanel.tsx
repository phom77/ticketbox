import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, Send, Undo2 } from 'lucide-react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  decideTransfer,
  getTransferState,
  lookupTransferRecipient,
  offerTransfer,
  type TransferState,
} from '../../api/tickets';
import { Button, Card, Field, TextInput } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import {
  isTransferEmail,
  normalizeEmail,
  transferBlockerKey,
} from '../../features/ticket/transfer';
import { Note } from './WalletParts';
import './wallet.css';

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

type Step =
  | { name: 'closed' }
  | { name: 'email'; error?: string }
  | { name: 'confirm'; email: string; displayName: string };

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiClientError && error.message ? error.message : fallback;
}

/** Transfer actions and state for one ticket: offer, pending offer, received and given away. */
export function TicketTransferPanel({ ticketId }: { ticketId: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<TransferState | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step>({ name: 'closed' });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getTransferState(ticketId, controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setState(loaded);
        setFailed(false);
      })
      .catch((error) => {
        if (controller.signal.aborted || isRequestCanceled(error)) return;
        setFailed(true);
      });
    return () => controller.abort();
  }, [ticketId, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  async function checkRecipient(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!isTransferEmail(email)) {
      setStep({ name: 'email', error: t('customer:transfer_emailInvalid') });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const recipient = await lookupTransferRecipient(ticketId, normalizeEmail(email));
      setStep({
        name: 'confirm',
        email: normalizeEmail(email),
        displayName: recipient.displayName,
      });
    } catch (error) {
      setStep({ name: 'email', error: messageOf(error, t('customer:transfer_lookupFailed')) });
    } finally {
      setBusy(false);
    }
  }

  async function send(confirmed: Extract<Step, { name: 'confirm' }>) {
    if (busy) return;
    setBusy(true);
    try {
      await offerTransfer(ticketId, confirmed.email);
      setNotice({
        tone: 'success',
        text: t('customer:transfer_sent', { name: confirmed.displayName }),
      });
      setStep({ name: 'closed' });
      setEmail('');
      reload();
    } catch (error) {
      setNotice({ tone: 'error', text: messageOf(error, t('customer:transfer_sendFailed')) });
      setStep({ name: 'email' });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(transferId: string) {
    if (busy) return;
    setBusy(true);
    try {
      await decideTransfer(transferId, 'cancel');
      setNotice({ tone: 'success', text: t('customer:transfer_cancelled') });
      reload();
    } catch (error) {
      setNotice({ tone: 'error', text: messageOf(error, t('customer:transfer_cancelFailed')) });
      reload();
    } finally {
      setBusy(false);
    }
  }

  if (failed && !state) {
    return (
      <Card title={t('customer:transfer_title')} aria-label={t('customer:transfer_title')}>
        <div className="wl-stack">
          <p className="wl-muted">{t('customer:transfer_unavailable')}</p>
          <div className="wl-actions">
            <Button onClick={reload}>{t('customer:myTicketsPage_thuLai')}</Button>
          </div>
        </div>
      </Card>
    );
  }
  if (!state) return null;

  const blockerKey = transferBlockerKey(state.blockedReason);
  const cutoff = state.cutoffAt ? dateTime.format(new Date(state.cutoffAt)) : '';
  const nothingToShow =
    !state.pending &&
    !state.canTransfer &&
    !blockerKey &&
    !state.receivedFromName &&
    !state.transferredToName &&
    !notice;
  if (nothingToShow) return null;

  return (
    <Card title={t('customer:transfer_title')} aria-label={t('customer:transfer_title')}>
      <div className="wl-stack">
        {notice ? (
          <Note
            tone={notice.tone === 'error' ? 'danger' : 'success'}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </Note>
        ) : null}

        {state.receivedFromName ? (
          <Note
            tone="info"
            title={t('customer:transfer_receivedFrom', { name: state.receivedFromName })}
          >
            {t('customer:transfer_receivedNote')}
          </Note>
        ) : null}

        {state.transferredToName ? (
          <Note
            tone="neutral"
            title={t('customer:transfer_transferredTo', { name: state.transferredToName })}
          />
        ) : null}

        {state.pending ? (
          <Note
            tone="warning"
            role="status"
            title={t('customer:transfer_pendingTitle')}
            actions={
              <Button
                icon={<Undo2 size={17} aria-hidden="true" />}
                loading={busy}
                onClick={() => void cancel(state.pending!.id)}
              >
                {busy ? t('customer:transfer_cancelling') : t('customer:transfer_cancelAction')}
              </Button>
            }
          >
            {t('customer:transfer_pendingBody', {
              name: state.pending.otherPartyName,
              date: dateTime.format(new Date(state.pending.expiresAt)),
            })}
          </Note>
        ) : null}

        {!state.pending && blockerKey ? (
          <Note tone="neutral">{t(blockerKey, { date: cutoff })}</Note>
        ) : null}

        {state.canTransfer && step.name === 'closed' ? (
          <>
            <p className="wl-muted">{t('customer:transfer_intro')}</p>
            <div className="wl-actions">
              <Button
                icon={<ArrowRightLeft size={18} aria-hidden="true" />}
                onClick={() => setStep({ name: 'email' })}
              >
                {t('customer:transfer_action')}
              </Button>
            </div>
          </>
        ) : null}

        {state.canTransfer && step.name === 'email' ? (
          <form className="wl-form" onSubmit={(event) => void checkRecipient(event)} noValidate>
            <ul className="wl-rules">
              <li>{t('customer:transfer_ruleCutoff', { date: cutoff })}</li>
              <li>{t('customer:transfer_ruleNewQr')}</li>
              <li>{t('customer:transfer_ruleCancel')}</li>
              <li>{t('customer:transfer_ruleOnce')}</li>
            </ul>
            <Field
              label={t('customer:transfer_emailLabel')}
              hint={t('customer:transfer_emailHelp')}
              error={step.error}
            >
              <TextInput
                type="email"
                inputMode="email"
                autoComplete="off"
                value={email}
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <div className="wl-actions">
              <Button variant="primary" type="submit" loading={busy}>
                {busy ? t('customer:transfer_checking') : t('customer:transfer_continue')}
              </Button>
              <Button onClick={() => setStep({ name: 'closed' })}>
                {t('customer:transfer_close')}
              </Button>
            </div>
          </form>
        ) : null}

        {state.canTransfer && step.name === 'confirm' ? (
          <div className="wl-form" role="group" aria-labelledby="ticket-transfer-confirm">
            <h3 className="wl-heading" id="ticket-transfer-confirm">
              {t('customer:transfer_confirmTitle', { name: step.displayName })}
            </h3>
            <p className="wl-muted">{t('customer:transfer_confirmBody', { email: step.email })}</p>
            <div className="wl-actions">
              <Button
                variant="primary"
                icon={<Send size={17} aria-hidden="true" />}
                loading={busy}
                onClick={() => void send(step)}
              >
                {busy ? t('customer:transfer_sending') : t('customer:transfer_send')}
              </Button>
              <Button onClick={() => setStep({ name: 'email' })}>
                {t('customer:transfer_back')}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
