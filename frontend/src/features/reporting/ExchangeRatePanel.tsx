import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getUsdRateHistory, setUsdRate, type UsdRateHistory } from '../../api/exchangeRate';
import { DateTimePicker } from '../../components/date/DateTimePicker';
import { Button, Callout, DataTable, Field, TextInput } from '../../components/ui';
import { useToast } from '../../components/feedback/toast-context';
import { dateFormatter, numberFormatter } from '../../data/formatters';
import { reportingToday } from './salesPeriod';
import '../../pages/admin/settings/adminSettings.css';

const day = dateFormatter({ dateStyle: 'medium', timeZone: 'UTC' });
const rateFormat = numberFormatter({ maximumFractionDigits: 2 });
const asDay = (value: string) => day.format(new Date(`${value}T00:00:00Z`));

/** Platform administrators set the VND per USD rate that organizations see on sales reports. History is kept. */
export function ExchangeRatePanel() {
  const { t } = useTranslation();
  const toast = useToast();
  const [data, setData] = useState<UsdRateHistory>();
  const [failed, setFailed] = useState(false);
  const [rate, setRate] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(() => reportingToday());
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const load = useCallback((signal?: AbortSignal) => {
    setFailed(false);
    getUsdRateHistory(signal)
      .then(setData)
      .catch((failure: unknown) => {
        if (!isRequestCanceled(failure)) setFailed(true);
      });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const superseded =
    data && effectiveFrom && effectiveFrom <= reportingToday()
      ? data.history
          .filter(
            (entry) =>
              entry.effectiveFrom > effectiveFrom && entry.effectiveFrom <= reportingToday(),
          )
          .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0]
      : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(rate.replace(',', '.'));
    if (!Number.isFinite(value) || value < 1 || value > 1000000 || !effectiveFrom) {
      setError(t('operations-reports:rateInvalid'));
      return;
    }
    setError(undefined);
    setSaving(true);
    try {
      const result = await setUsdRate(Math.round(value * 100) / 100, effectiveFrom);
      setData(result.data);
      setRate('');
      toast.success(t('operations-reports:rateSaved'));
    } catch (failure) {
      toast.error(
        failure instanceof ApiClientError
          ? failure.message
          : t('operations-reports:rateSaveFailed'),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="set-rate">
      <p className="tb-card-description">{t('operations-reports:rateHelp')}</p>
      {failed ? (
        <Callout
          tone="danger"
          role="alert"
          title={t('operations-reports:rateLoadError')}
          actions={
            <Button size="sm" onClick={() => load()}>
              {t('operations-reports:retry')}
            </Button>
          }
        />
      ) : !data ? (
        <p role="status">{t('operations-reports:loading')}</p>
      ) : (
        <>
          <p className="set-rate-current">
            <strong>
              {data.current
                ? t('operations-reports:rateCurrent', {
                    rate: rateFormat.format(data.current.vndPerUsd),
                    date: asDay(data.current.effectiveFrom),
                  })
                : t('operations-reports:rateNone')}
            </strong>
          </p>
          <form className="set-rate-form" onSubmit={submit} noValidate>
            <Field label={t('operations-reports:rateField')} error={error} suffix="₫">
              <TextInput
                name="vndPerUsd"
                inputMode="decimal"
                autoComplete="off"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
              />
            </Field>
            <DateTimePicker
              dateOnly
              name="effectiveFrom"
              label={t('operations-reports:rateEffective')}
              value={effectiveFrom ? `${effectiveFrom}T00:00` : ''}
              onChange={(value) => setEffectiveFrom(value.slice(0, 10))}
            />
            <Button type="submit" variant="primary" loading={saving}>
              {t('operations-reports:rateSave')}
            </Button>
          </form>
          {superseded && (
            <Callout
              tone="warning"
              role="status"
              title={t('operations-reports:rateSuperseded', {
                date: asDay(superseded.effectiveFrom),
              })}
            />
          )}
          {data.history.length > 0 && (
            <DataTable
              caption={t('operations-reports:rateHistory')}
              rows={data.history}
              rowKey={(entry) => entry.id}
              columns={[
                {
                  key: 'effective',
                  header: t('operations-reports:rateEffective'),
                  cell: (entry) => asDay(entry.effectiveFrom),
                },
                {
                  key: 'rate',
                  header: t('operations-reports:rateField'),
                  numeric: true,
                  cell: (entry) => rateFormat.format(entry.vndPerUsd),
                },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
