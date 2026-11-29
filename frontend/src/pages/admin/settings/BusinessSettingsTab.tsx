import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import {
  getBusinessSettings,
  saveBusinessSetting,
  type BusinessSetting,
  type BusinessSettingsService,
} from '../../../api/businessSettings';
import { AdminSection } from '../../../components/admin/AdminSection';
import { useToast } from '../../../components/feedback/toast-context';
import { numberFormatter } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { ExchangeRatePanel } from '../../../features/reporting/ExchangeRatePanel';
import '../platform/platform.css';

const integer = numberFormatter();
type Unit = 'minutes' | 'hours' | 'days' | 'people';
type FieldSpec = {
  service: BusinessSettingsService;
  key: string;
  field: string;
  unit?: Unit;
  kind?: 'text' | 'email' | 'url';
};
type GroupSpec = { id: string; fields: FieldSpec[] };

const groups: GroupSpec[] = [
  {
    id: 'checkout',
    fields: [
      { service: 'ticketing', key: 'order.unpaidExpiry', field: 'unpaidExpiry', unit: 'minutes' },
      {
        service: 'ticketing',
        key: 'queue.shoppingSession',
        field: 'shoppingSession',
        unit: 'minutes',
      },
    ],
  },
  {
    id: 'queue',
    fields: [
      { service: 'ticketing', key: 'queue.openBefore', field: 'openBefore', unit: 'hours' },
      {
        service: 'ticketing',
        key: 'queue.admissionCapacity',
        field: 'admissionCapacity',
        unit: 'people',
      },
      {
        service: 'ticketing',
        key: 'queue.globalAdmissionCapacity',
        field: 'globalAdmissionCapacity',
        unit: 'people',
      },
    ],
  },
  {
    id: 'refunds',
    fields: [
      {
        service: 'ticketing',
        key: 'refunds.escalationDays',
        field: 'escalationDays',
        unit: 'days',
      },
    ],
  },
  {
    id: 'email',
    fields: [
      { service: 'notification', key: 'email.senderName', field: 'senderName', kind: 'text' },
      {
        service: 'notification',
        key: 'email.senderAddress',
        field: 'senderAddress',
        kind: 'email',
      },
    ],
  },
  {
    id: 'links',
    fields: [
      { service: 'catalog', key: 'site.supportUrl', field: 'supportUrl', kind: 'url' },
      { service: 'catalog', key: 'site.termsUrl', field: 'termsUrl', kind: 'url' },
    ],
  },
];

type Loaded = Map<string, BusinessSetting>;
const cacheKey = (service: string, key: string) => `${service}:${key}`;

function problemDetails(failure: unknown) {
  if (!(failure instanceof ApiClientError) || failure.status !== 400) return undefined;
  const details = failure.details;
  return details && typeof details === 'object' ? (details as Record<string, unknown>) : {};
}

/** Business settings, grouped by what they change. Each group saves on its own and shows the server's validation. */
export function BusinessSettingsTab() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Loaded>(new Map());
  const [failed, setFailed] = useState<BusinessSettingsService[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const services: BusinessSettingsService[] = ['ticketing', 'notification', 'catalog'];
    setLoading(true);
    void Promise.all(
      services.map((service) =>
        getBusinessSettings(service, controller.signal).then(
          (list) => ({ service, list }),
          (failure: unknown) => {
            if (isRequestCanceled(failure)) return null;
            return { service, list: null };
          },
        ),
      ),
    ).then((results) => {
      if (controller.signal.aborted) return;
      const next: Loaded = new Map();
      const bad: BusinessSettingsService[] = [];
      for (const result of results) {
        if (!result) continue;
        if (!result.list) bad.push(result.service);
        else for (const item of result.list) next.set(cacheKey(result.service, item.key), item);
      }
      setSettings(next);
      setFailed(bad);
      setLoading(false);
    });
    return () => controller.abort();
  }, [attempt]);

  const update = useCallback((service: BusinessSettingsService, saved: BusinessSetting) => {
    setSettings((current) => new Map(current).set(cacheKey(service, saved.key), saved));
  }, []);

  if (loading) return <p role="status">{t('admin-platform:loading')}</p>;
  return (
    <>
      {failed.length ? (
        <p role="alert" className="admin-notice error platform-error">
          {t('admin-platform:settings_loadError')}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t('admin-platform:retry')}
          </button>
        </p>
      ) : null}
      {groups.map((group) => (
        <SettingsGroup
          key={group.id}
          group={group}
          settings={settings}
          unavailable={group.fields.some((field) => failed.includes(field.service))}
          onSaved={update}
        />
      ))}
      <AdminSection
        title={t('admin-platform:group_finance')}
        description={t('admin-platform:group_finance_description')}
      >
        <ExchangeRatePanel />
      </AdminSection>
    </>
  );
}

function SettingsGroup({
  group,
  settings,
  unavailable,
  onSaved,
}: {
  group: GroupSpec;
  settings: Loaded;
  unavailable: boolean;
  onSaved: (service: BusinessSettingsService, saved: BusinessSetting) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const current = useMemo(
    () =>
      Object.fromEntries(
        group.fields.map((field) => [
          field.key,
          String(settings.get(cacheKey(field.service, field.key))?.value ?? ''),
        ]),
      ),
    [group.fields, settings],
  );
  const [draft, setDraft] = useState<Record<string, string>>(current);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(current), [current]);

  const dirty = group.fields.filter((field) => draft[field.key] !== current[field.key]);

  /** "1 hour", "24 hours": the unit follows the number. */
  function amount(unit: Unit, count: number) {
    return `${integer.format(count)} ${t(`admin-platform:unit_${unit}`, { count })}`;
  }

  function errorText(
    field: FieldSpec,
    setting: BusinessSetting | undefined,
    details: Record<string, unknown>,
  ) {
    if (field.unit) {
      const min = Number(details.min ?? setting?.min);
      const max = Number(details.max ?? setting?.max);
      if (Number.isFinite(min) && Number.isFinite(max)) {
        return t('admin-platform:error_range', {
          min: integer.format(min),
          max: amount(field.unit, max),
        });
      }
      return t('admin-platform:error_number');
    }
    if (field.kind === 'url') return t('admin-platform:error_url');
    if (field.kind === 'email') return t('admin-platform:error_email');
    const maxLength = Number(details.maxLength ?? setting?.maxLength);
    return Number.isFinite(maxLength)
      ? t('admin-platform:error_length', { max: integer.format(maxLength) })
      : t('admin-platform:error_generic');
  }

  async function save() {
    if (saving || !dirty.length) return;
    const nextErrors: Record<string, string> = {};
    setSaving(true);
    let saved = 0;
    for (const field of dirty) {
      const setting = settings.get(cacheKey(field.service, field.key));
      const raw = draft[field.key].trim();
      let value: number | string = raw;
      if (field.unit) {
        value = Number(raw);
        if (raw === '' || !Number.isFinite(value)) {
          nextErrors[field.key] = errorText(field, setting, {});
          continue;
        }
      }
      try {
        const result = await saveBusinessSetting(field.service, field.key, value);
        onSaved(field.service, result.data);
        saved += 1;
      } catch (failure) {
        const details = problemDetails(failure);
        if (details) nextErrors[field.key] = errorText(field, setting, details);
        else {
          toast.error(t('admin-platform:settings_saveError'));
          break;
        }
      }
    }
    setErrors(nextErrors);
    setSaving(false);
    if (saved && !Object.keys(nextErrors).length) toast.success(t('admin-platform:settings_saved'));
  }

  return (
    <AdminSection
      title={t(`admin-platform:group_${group.id}`)}
      description={t(`admin-platform:group_${group.id}_description`)}
    >
      <form
        className="platform-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {group.fields.map((field) => {
          const setting = settings.get(cacheKey(field.service, field.key));
          const id = `setting-${field.field}`;
          const error = errors[field.key];
          const shown = Number(draft[field.key]);
          const unit = field.unit
            ? t(`admin-platform:unit_${field.unit}`, { count: Number.isFinite(shown) ? shown : 0 })
            : undefined;
          const defaultValue = setting?.default;
          return (
            <div className="platform-field" key={field.key}>
              <label htmlFor={id}>{t(`admin-platform:field_${field.field}`)}</label>
              <div className="platform-field-input">
                <input
                  id={id}
                  type={field.unit ? 'number' : field.kind === 'email' ? 'email' : 'text'}
                  inputMode={field.unit ? 'numeric' : undefined}
                  min={setting?.min}
                  max={setting?.max}
                  maxLength={setting?.maxLength}
                  value={draft[field.key] ?? ''}
                  disabled={unavailable || saving}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
                  onChange={(event) => {
                    setDraft({ ...draft, [field.key]: event.target.value });
                    if (error) setErrors({ ...errors, [field.key]: '' });
                  }}
                />
                {unit ? <span className="platform-field-unit">{unit}</span> : null}
              </div>
              {error ? (
                <p id={`${id}-error`} className="platform-field-error" role="alert">
                  {error}
                </p>
              ) : null}
              <p id={`${id}-hint`} className="platform-field-hint">
                {t(`admin-platform:hint_${field.field}`)}{' '}
                {setting
                  ? field.unit
                    ? t('admin-platform:hint_range', {
                        default: amount(field.unit, Number(defaultValue)),
                        min: setting.min !== undefined ? integer.format(setting.min) : '',
                        max: setting.max !== undefined ? amount(field.unit, setting.max) : '',
                      })
                    : defaultValue
                      ? t('admin-platform:hint_default', { value: String(defaultValue) })
                      : t('admin-platform:hint_noDefault')
                  : null}
                {setting?.updatedAt
                  ? ` ${t('admin-platform:hint_savedBy', {
                      name: setting.updatedBy ?? t('admin-platform:unknownPerson'),
                      date: formatAdminDateTime(setting.updatedAt),
                    })}`
                  : null}
              </p>
            </div>
          );
        })}
        <div className="platform-form-footer">
          <button
            type="submit"
            className="admin-primary-action"
            disabled={!dirty.length || saving || unavailable}
          >
            {t(saving ? 'admin-platform:settings_saving' : 'admin-platform:settings_save')}
          </button>
          {dirty.length ? (
            <button
              type="button"
              className="admin-secondary-action"
              disabled={saving}
              onClick={() => {
                setDraft(current);
                setErrors({});
              }}
            >
              {t('admin-platform:settings_discard')}
            </button>
          ) : null}
        </div>
      </form>
    </AdminSection>
  );
}
