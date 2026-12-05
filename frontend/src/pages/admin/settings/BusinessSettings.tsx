import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import {
  getBusinessSettings,
  saveBusinessSetting,
  type BusinessSetting,
  type BusinessSettingsService,
} from '../../../api/businessSettings';
import { Button, Callout, Card, Field, TextInput } from '../../../components/ui';
import { useToast } from '../../../components/feedback/toast-context';
import { numberFormatter } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { settingsGroups, type FieldSpec, type GroupSpec, type Unit } from './settingsGroups';
import './adminSettings.css';

const integer = numberFormatter();
type Loaded = Map<string, BusinessSetting>;
const cacheKey = (service: string, key: string) => `${service}:${key}`;

function problemDetails(failure: unknown) {
  if (!(failure instanceof ApiClientError) || failure.status !== 400) return undefined;
  const details = failure.details;
  return details && typeof details === 'object' ? (details as Record<string, unknown>) : {};
}

/** Loads the business settings of the three services that own them. */
function useBusinessSettings() {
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
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { settings, failed, loading, update, retry };
}

/** Business settings, grouped by what they change. Each group saves on its own and shows the server's validation. */
export function BusinessSettings({
  onDirtyChange,
}: {
  onDirtyChange: (group: string, dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const { settings, failed, loading, update, retry } = useBusinessSettings();

  if (loading)
    return (
      <div className="tb-table-state" role="status">
        <span className="sr-only">{t('admin-platform:loading')}</span>
        <div aria-hidden="true" className="tb-skeleton-rows">
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} className="tb-skeleton" />
          ))}
        </div>
      </div>
    );
  return (
    <>
      {failed.length ? (
        <Callout
          tone="danger"
          role="alert"
          title={t('admin-platform:settings_loadError')}
          actions={
            <Button size="sm" onClick={retry}>
              {t('admin-platform:retry')}
            </Button>
          }
        />
      ) : null}
      {settingsGroups.map((group) => (
        <SettingsGroup
          key={group.id}
          group={group}
          settings={settings}
          unavailable={group.fields.some((field) => failed.includes(field.service))}
          onSaved={update}
          onDirtyChange={onDirtyChange}
        />
      ))}
    </>
  );
}

function SettingsGroup({
  group,
  settings,
  unavailable,
  onSaved,
  onDirtyChange,
}: {
  group: GroupSpec;
  settings: Loaded;
  unavailable: boolean;
  onSaved: (service: BusinessSettingsService, saved: BusinessSetting) => void;
  onDirtyChange: (group: string, dirty: boolean) => void;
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
  const dirtyCount = dirty.length;
  useEffect(() => {
    onDirtyChange(group.id, dirtyCount > 0);
    return () => onDirtyChange(group.id, false);
  }, [group.id, dirtyCount, onDirtyChange]);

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
    <Card
      id={`settings-group-${group.id}`}
      tabIndex={-1}
      className="set-card"
      title={t(`admin-platform:group_${group.id}`)}
      description={t(`admin-platform:group_${group.id}_description`)}
    >
      <form
        className="set-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="set-fields">
          {group.fields.map((field) => {
            const setting = settings.get(cacheKey(field.service, field.key));
            const error = errors[field.key];
            const shown = Number(draft[field.key]);
            const unit = field.unit
              ? t(`admin-platform:unit_${field.unit}`, {
                  count: Number.isFinite(shown) ? shown : 0,
                })
              : undefined;
            const defaultValue = setting?.default;
            const rangeHint = setting
              ? field.unit
                ? t('admin-platform:hint_range', {
                    default: amount(field.unit, Number(defaultValue)),
                    min: setting.min !== undefined ? integer.format(setting.min) : '',
                    max: setting.max !== undefined ? amount(field.unit, setting.max) : '',
                  })
                : defaultValue
                  ? t('admin-platform:hint_default', { value: String(defaultValue) })
                  : t('admin-platform:hint_noDefault')
              : null;
            return (
              <Field
                key={field.key}
                label={t(`admin-platform:field_${field.field}`)}
                error={error}
                suffix={unit}
                hint={
                  <>
                    {t(`admin-platform:hint_${field.field}`)} {rangeHint}
                    {setting?.updatedAt ? (
                      <span className="set-saved-by">
                        {t('admin-platform:hint_savedBy', {
                          name: setting.updatedBy ?? t('admin-platform:unknownPerson'),
                          date: formatAdminDateTime(setting.updatedAt),
                        })}
                      </span>
                    ) : null}
                  </>
                }
              >
                <TextInput
                  type={field.unit ? 'number' : field.kind === 'email' ? 'email' : 'text'}
                  inputMode={field.unit ? 'numeric' : undefined}
                  min={setting?.min}
                  max={setting?.max}
                  maxLength={setting?.maxLength}
                  value={draft[field.key] ?? ''}
                  disabled={unavailable || saving}
                  onChange={(event) => {
                    setDraft({ ...draft, [field.key]: event.target.value });
                    if (error) setErrors({ ...errors, [field.key]: '' });
                  }}
                />
              </Field>
            );
          })}
        </div>
        <div className="set-savebar">
          <p className="set-dirty" role="status" data-dirty={dirtyCount ? '' : undefined}>
            {dirtyCount
              ? t('admin-platform:settings_unsaved', { count: dirtyCount })
              : t('admin-platform:settings_noChanges')}
          </p>
          <div className="set-savebar-actions">
            {dirtyCount ? (
              <Button
                disabled={saving}
                onClick={() => {
                  setDraft(current);
                  setErrors({});
                }}
              >
                {t('admin-platform:settings_discard')}
              </Button>
            ) : null}
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={!dirtyCount || unavailable}
            >
              {t(saving ? 'admin-platform:settings_saving' : 'admin-platform:settings_save')}
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
