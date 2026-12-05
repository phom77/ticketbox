import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError } from '../../api/client';
import { addGuestListEntry } from '../../api/management/guestLists';
import { useToast } from '../../components/feedback/toast-context';
import { Button, Callout, Dialog, Field, TextArea, TextInput } from '../../components/ui';

/** Adds one guest to the list of a released performance. A phone number already on the list is refused. */
export function AddGuestDialog({
  performanceId,
  onClose,
  onAdded,
}: {
  performanceId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [category, setCategory] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setDuplicate(false);
    setError('');
    try {
      await addGuestListEntry(performanceId, {
        phone: phone.trim(),
        fullName: fullName.trim(),
        category: category.trim() || null,
        sponsor: sponsor.trim() || null,
        notes: notes.trim() || null,
      });
      toast.success(t('event-content:guestsAdded'));
      onAdded();
    } catch (failure) {
      if (failure instanceof ApiClientError && failure.status === 409) setDuplicate(true);
      else setError(t('event-content:guestsAddFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={t('event-content:guestsAddTitle')}
      description={t('event-content:guestsAddHelp')}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('event-content:guestsCancel')}
          </Button>
          <Button
            type="submit"
            form="add-guest-form"
            variant="primary"
            loading={busy}
            disabled={!phone.trim() || !fullName.trim()}
          >
            {t('event-content:guestsAdd')}
          </Button>
        </>
      }
    >
      <form id="add-guest-form" className="guest-add-form" onSubmit={(event) => void submit(event)}>
        <Field
          label={t('event-content:guestsPhone')}
          required
          error={duplicate ? t('event-content:guestsDuplicatePhone') : undefined}
        >
          <TextInput
            type="tel"
            inputMode="tel"
            maxLength={20}
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              setDuplicate(false);
            }}
          />
        </Field>
        <Field label={t('event-content:guestsFullName')} required>
          <TextInput
            maxLength={200}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </Field>
        <Field label={t('event-content:guestsCategory')}>
          <TextInput
            maxLength={100}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
        </Field>
        <Field label={t('event-content:guestsSponsor')}>
          <TextInput
            maxLength={200}
            value={sponsor}
            onChange={(event) => setSponsor(event.target.value)}
          />
        </Field>
        <Field label={t('event-content:guestsNotes')}>
          <TextArea
            rows={3}
            maxLength={500}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
        {error ? <Callout tone="danger" role="alert" title={error} /> : null}
      </form>
    </Dialog>
  );
}
