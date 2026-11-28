import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getUsdRateHistory, setUsdRate, type UsdRateHistory } from '../../api/exchangeRate';
import { useToast } from '../../components/feedback/toast-context';
import { dateFormatter, numberFormatter } from '../../data/formatters';
import { reportingToday } from './salesPeriod';

const day = dateFormatter({ dateStyle: 'medium', timeZone: 'UTC' });
const rateFormat = numberFormatter({ maximumFractionDigits: 2 });
const asDay = (value: string) => day.format(new Date(`${value}T00:00:00Z`));

/** Platform administrators set the VND per USD rate that organizations see on sales reports. History is kept. */
export function ExchangeRatePanel() {
  const { t } = useTranslation();
  const toast = useToast();
  const heading = useId();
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
    <section className="workspace-records-panel exchange-rate-panel" aria-labelledby={heading}>
      <h2 id={heading}>{t('operations-reports:rateTitle')}</h2>
      <p className="workspace-records-field-note">{t('operations-reports:rateHelp')}</p>
      {failed ? (
        <div role="alert">
          <p>{t('operations-reports:rateLoadError')}</p>
          <button type="button" className="admin-secondary-action" onClick={() => load()}>
            {t('operations-reports:retry')}
          </button>
        </div>
      ) : !data ? (
        <p role="status">{t('operations-reports:loading')}</p>
      ) : (
        <>
          <p>
            {data.current
              ? t('operations-reports:rateCurrent', {
                  rate: rateFormat.format(data.current.vndPerUsd),
                  date: asDay(data.current.effectiveFrom),
                })
              : t('operations-reports:rateNone')}
          </p>
          <form className="exchange-rate-form" onSubmit={submit} noValidate>
            <label className="workspace-records-field">
              {t('operations-reports:rateField')}
              <input
                name="vndPerUsd"
                inputMode="decimal"
                value={rate}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setRate(event.target.value)}
              />
            </label>
            <label className="workspace-records-field">
              {t('operations-reports:rateEffective')}
              <input
                name="effectiveFrom"
                type="date"
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
              />
            </label>
            <button className="admin-primary-action" type="submit" disabled={saving}>
              {t('operations-reports:rateSave')}
            </button>
          </form>
          {superseded && (
            <p role="note" className="workspace-records-field-note">
              {t('operations-reports:rateSuperseded', { date: asDay(superseded.effectiveFrom) })}
            </p>
          )}
          {error && (
            <p role="alert" className="settings-field-error">
              {error}
            </p>
          )}
          {data.history.length > 0 && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="sr-only">{t('operations-reports:rateHistory')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('operations-reports:rateEffective')}</th>
                    <th scope="col">{t('operations-reports:rateField')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map((entry) => (
                    <tr key={entry.id}>
                      <td>{asDay(entry.effectiveFrom)}</td>
                      <td>{rateFormat.format(entry.vndPerUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
