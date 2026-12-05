import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Building2,
  FileText,
  ImageUp,
  LineChart,
  Lock,
  Palette,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ApiClientError } from '../../api/client';
import {
  getOrganizationProfile,
  LOGO_MAX_BYTES,
  LOGO_MIN_SIDE,
  LOGO_TYPES,
  removeOrganizationLogo,
  updateOrganizationProfile,
  updateStatementDetails,
  uploadOrganizationLogo,
  type OrganizationProfile,
  type ReportingCurrency,
} from '../../api/organizationProfile';
import { useToast } from '../../components/feedback/toast-context';
import {
  Button,
  Callout,
  Card,
  DisplayPreferences,
  EmptyState,
  Field,
  Page,
  PageHeader,
  SegmentedControl,
  TextInput,
} from '../../components/ui';
import { useOrganization } from '../../features/organizations/OrganizationProvider';
import { resetDisplayMoney } from '../../features/reporting/useDisplayMoney';
import { supportEmail } from '../../features/organizations/supportEmail';
import { TimezonePicker } from '../../features/organizations/TimezonePicker';
import '../admin/settings/adminSettings.css';
import './OrganizationSettingsPage.css';

type Errors = Record<string, string>;
type Section = 'profile' | 'details' | 'reporting' | 'logo';
type CardName = 'profile' | 'details' | 'reporting' | 'display';
type EditableCard = Exclude<CardName, 'display'>;
const sections: Array<{ id: CardName; label: string; icon: LucideIcon }> = [
  { id: 'profile', label: 'organization-settings:profile', icon: Building2 },
  { id: 'details', label: 'organization-settings:details', icon: FileText },
  { id: 'reporting', label: 'organization-settings:reporting', icon: LineChart },
  { id: 'display', label: 'organization-settings:displayPreferences', icon: Palette },
];
const headingIdOf = (card: CardName) => `settings-heading-${card}`;
const cardOf = (section: Section): EditableCard => (section === 'logo' ? 'profile' : section);

function imageSide(file: File): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    image.src = url;
  });
}

export function OrganizationSettingsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const organization = useOrganization();
  const id = organization?.selected?.id;
  const [parameters, setParameters] = useSearchParams();
  const requested = parameters.get('section');
  const active: CardName = sections.some((item) => item.id === requested)
    ? (requested as CardName)
    : 'profile';
  const [profile, setProfile] = useState<OrganizationProfile>();
  const [failed, setFailed] = useState(false);
  // Only the card that was saved is re-keyed, so unsaved edits in the other cards survive a conflict.
  const [reloads, setReloads] = useState<Record<EditableCard, number>>({
    profile: 0,
    details: 0,
    reporting: 0,
  });
  const [notice, setNotice] = useState<{ card: EditableCard; text: string }>();
  const [dirty, setDirty] = useState<Record<EditableCard, boolean>>({
    profile: false,
    details: false,
    reporting: false,
  });
  const markDirty = useCallback(
    (card: EditableCard) => (value: boolean) =>
      setDirty((current) => (current[card] === value ? current : { ...current, [card]: value })),
    [],
  );
  const moveFocus = useRef(false);
  const [saving, setSaving] = useState<Section>();
  const [errors, setErrors] = useState<Errors>({});
  const [errorSection, setErrorSection] = useState<Section>();

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) return;
      try {
        setProfile(await getOrganizationProfile(id, signal));
        setFailed(false);
      } catch (failure) {
        if (!signal?.aborted) setFailed(true);
        void failure;
      }
    },
    [id],
  );

  useEffect(() => {
    const controller = new AbortController();
    setProfile(undefined);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    document.getElementById(headingIdOf(active))?.focus();
  }, [active]);

  async function save(
    section: Section,
    call: () => Promise<{ data: OrganizationProfile }>,
    done = t('organization-settings:saved'),
  ) {
    setSaving(section);
    setNotice(undefined);
    setErrors({});
    try {
      const result = await call();
      setProfile(result.data);
      toast.success(done);
    } catch (failure) {
      const status = failure instanceof ApiClientError ? failure.status : 0;
      if (status === 409 || status === 403) {
        const card = cardOf(section);
        await load();
        setReloads((value) => ({ ...value, [card]: value[card] + 1 }));
        setNotice({
          card,
          text: t(
            status === 409 ? 'organization-settings:conflict' : 'organization-settings:lostGrant',
          ),
        });
      } else if (status === 400 && failure instanceof ApiClientError && failure.details) {
        setErrors(failure.details as Errors);
        setErrorSection(section);
      } else if (status === 503 && section === 'logo') {
        toast.error(failure instanceof ApiClientError ? failure.message : '');
      } else {
        toast.error(
          failure instanceof ApiClientError
            ? failure.message
            : t('organization-settings:saveFailed'),
        );
      }
    } finally {
      setSaving(undefined);
    }
  }

  if (!id) return null;
  const header = <PageHeader title={t('organization-settings:title')} />;
  if (failed && !profile) {
    return (
      <Page width="narrow">
        {header}
        <div role="alert">
          <EmptyState
            title={t('organization-settings:loadError')}
            action={
              <Button size="sm" onClick={() => void load()}>
                {t('organization-settings:retry')}
              </Button>
            }
          />
        </div>
      </Page>
    );
  }
  if (!profile) {
    return (
      <Page width="narrow">
        {header}
        <Card>
          <p role="status">{t('organization-settings:loading')}</p>
        </Card>
      </Page>
    );
  }

  const contact = {
    contactEmail: profile.contactEmail ?? '',
    contactPhone: profile.contactPhone ?? '',
    website: profile.website ?? '',
    reportingTimezone: profile.reportingTimezone,
  };
  const fieldErrors = (section: Section): Errors => (errorSection === section ? errors : {});
  const panel = (card: CardName, content: ReactNode) => (
    <div hidden={active !== card} role="region" aria-labelledby={headingIdOf(card)}>
      {card !== 'display' && notice?.card === card && (
        <Callout tone="warning" title={notice.text} role="status" />
      )}
      {content}
    </div>
  );

  return (
    <Page width="narrow">
      {header}
      <div className="set-layout">
        <nav className="set-index" aria-label={t('organization-settings:sections')}>
          {sections.map(({ id: section, label, icon: Icon }) => (
            <div key={section}>
              <button
                type="button"
                aria-current={active === section ? 'page' : undefined}
                onClick={() => {
                  if (section !== active) moveFocus.current = true;
                  const next = new URLSearchParams(parameters);
                  next.set('section', section);
                  setParameters(next, { replace: true });
                }}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="set-index-label">{t(label)}</span>
                {section !== 'display' && dirty[section] && (
                  <span
                    className="set-dot"
                    role="img"
                    aria-label={t('organization-settings:unsavedChanges')}
                  />
                )}
              </button>
            </div>
          ))}
        </nav>
        <div className="set-content">
          {panel(
            'profile',
            <ProfileCard
              key={`profile-${reloads.profile}`}
              profile={profile}
              onDirty={markDirty('profile')}
              busy={saving !== undefined}
              errors={fieldErrors('profile')}
              onSave={(values) =>
                save('profile', () =>
                  updateOrganizationProfile(
                    id,
                    { ...values, reportingTimezone: profile.reportingTimezone },
                    profile.version,
                  ),
                )
              }
              logo={
                <LogoField
                  profile={profile}
                  busy={saving !== undefined}
                  onChoose={(file) =>
                    save(
                      'logo',
                      () => uploadOrganizationLogo(id, file, profile.version),
                      t('organization-settings:logoSaved'),
                    )
                  }
                  onRemove={() =>
                    save(
                      'logo',
                      () => removeOrganizationLogo(id, profile.version),
                      t('organization-settings:logoRemoved'),
                    )
                  }
                />
              }
            />,
          )}
          {panel(
            'details',
            <DetailsCard
              key={`details-${reloads.details}`}
              profile={profile}
              onDirty={markDirty('details')}
              busy={saving !== undefined}
              errors={fieldErrors('details')}
              onSave={(values) =>
                save('details', () => updateStatementDetails(id, values, profile.version))
              }
            />,
          )}
          {panel(
            'reporting',
            <ReportingCard
              key={`reporting-${reloads.reporting}`}
              profile={profile}
              onDirty={markDirty('reporting')}
              busy={saving !== undefined}
              errors={fieldErrors('reporting')}
              onSave={(zone, currency) =>
                save('reporting', () => {
                  resetDisplayMoney();
                  return updateOrganizationProfile(
                    id,
                    { ...contact, reportingTimezone: zone, reportingCurrency: currency },
                    profile.version,
                  );
                })
              }
            />,
          )}
          {panel(
            'display',
            <Card
              title={t('organization-settings:displayPreferences')}
              description={t('organization-settings:displayPreferencesHelp')}
              id={headingIdOf('display')}
              tabIndex={-1}
            >
              <DisplayPreferences />
            </Card>,
          )}
        </div>
      </div>
    </Page>
  );
}

/** A settings card: heading (focus target for the section index), help, read-only note and a form. */
function SettingsCard({
  card,
  title,
  help,
  readOnlyNote,
  children,
}: {
  card: EditableCard;
  title: string;
  help?: string;
  readOnlyNote?: string;
  children: ReactNode;
}) {
  return (
    <section className="tb-card">
      <header className="tb-card-header">
        <div>
          <h2 className="tb-card-title" id={headingIdOf(card)} tabIndex={-1}>
            {title}
          </h2>
          {help && <p className="tb-card-description">{help}</p>}
          {readOnlyNote && (
            <p className="set-readonly" data-testid="read-only-note">
              <Lock size={16} aria-hidden="true" />
              {readOnlyNote}
            </p>
          )}
        </div>
      </header>
      {children}
    </section>
  );
}

function SaveBar({ dirty, busy, label }: { dirty: boolean; busy: boolean; label: string }) {
  const { t } = useTranslation();
  return (
    <div className="set-savebar">
      <span className="set-dirty" data-dirty={dirty || undefined}>
        {dirty ? t('organization-settings:unsavedChanges') : ''}
      </span>
      <Button type="submit" variant="primary" disabled={busy}>
        {label}
      </Button>
    </div>
  );
}

function TextField({
  label,
  name,
  value,
  onChange,
  error,
  readOnly,
  type = 'text',
  maxLength,
  hint,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  readOnly: boolean;
  type?: string;
  maxLength: number;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      <TextInput
        name={name}
        type={type}
        value={value}
        maxLength={maxLength}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function ProfileCard({
  profile,
  busy,
  errors,
  onSave,
  onDirty,
  logo,
}: {
  onDirty: (dirty: boolean) => void;
  profile: OrganizationProfile;
  busy: boolean;
  errors: Errors;
  onSave: (values: { contactEmail: string; contactPhone: string; website: string }) => void;
  logo: ReactNode;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState(profile.contactEmail ?? '');
  const [phone, setPhone] = useState(profile.contactPhone ?? '');
  const [website, setWebsite] = useState(profile.website ?? '');
  const readOnly = !profile.canEditProfile;
  const changed =
    email !== (profile.contactEmail ?? '') ||
    phone !== (profile.contactPhone ?? '') ||
    website !== (profile.website ?? '');
  useEffect(() => onDirty(changed), [changed, onDirty]);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!readOnly) onSave({ contactEmail: email, contactPhone: phone, website });
  }
  return (
    <SettingsCard
      card="profile"
      title={t('organization-settings:profile')}
      readOnlyNote={readOnly ? t('organization-settings:needsMembers') : undefined}
    >
      <div className="set-form">
        <div className="set-name">
          <span className="tb-field-label">{t('organization-settings:displayName')}</span>
          <strong>{profile.displayName}</strong>
          <small className="tb-field-hint">
            {t('organization-settings:displayNameHelp')}{' '}
            {supportEmail && (
              <a href={`mailto:${supportEmail}?subject=${encodeURIComponent(profile.displayName)}`}>
                {t('organization-settings:contactTicketBox')}
              </a>
            )}
          </small>
        </div>
        {logo}
        <form className="set-form" noValidate onSubmit={submit}>
          <div className="set-fields">
            <TextField
              label={t('organization-settings:contactEmail')}
              name="contactEmail"
              type="email"
              value={email}
              onChange={setEmail}
              error={errors.contactEmail}
              readOnly={readOnly}
              maxLength={254}
            />
            <TextField
              label={t('organization-settings:contactPhone')}
              name="contactPhone"
              type="tel"
              value={phone}
              onChange={setPhone}
              error={errors.contactPhone}
              readOnly={readOnly}
              maxLength={32}
            />
            <TextField
              label={t('organization-settings:website')}
              name="website"
              type="url"
              value={website}
              onChange={setWebsite}
              error={errors.website}
              readOnly={readOnly}
              maxLength={2048}
              hint={t('organization-settings:websiteHint')}
            />
          </div>
          {!readOnly && (
            <SaveBar dirty={changed} busy={busy} label={t('organization-settings:saveProfile')} />
          )}
        </form>
      </div>
    </SettingsCard>
  );
}

function LogoField({
  profile,
  busy,
  onChoose,
  onRemove,
}: {
  profile: OrganizationProfile;
  busy: boolean;
  onChoose: (file: File) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const [problem, setProblem] = useState('');
  const editable = profile.canEditProfile;

  async function choose(file: File | undefined) {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) return setProblem(t('organization-settings:logoBadType'));
    if (file.size > LOGO_MAX_BYTES) return setProblem(t('organization-settings:logoTooLarge'));
    const size = await imageSide(file);
    if (size && (size.width < LOGO_MIN_SIDE || size.height < LOGO_MIN_SIDE)) {
      return setProblem(t('organization-settings:logoTooSmall'));
    }
    setProblem('');
    onChoose(file);
  }

  return (
    <fieldset className="set-logo" disabled={busy}>
      <legend className="tb-field-label">{t('organization-settings:logo')}</legend>
      <div className="set-logo-frame" data-empty={!profile.logoUrl || undefined}>
        {profile.logoUrl ? (
          <img
            src={profile.logoUrl}
            alt={t('organization-settings:logoAlt', { name: profile.displayName })}
          />
        ) : (
          <ImageUp size={28} aria-hidden />
        )}
      </div>
      <div className="set-logo-side">
        <p className="tb-field-hint">{t('organization-settings:logoHelp')}</p>
        {editable && (
          <div className="set-logo-actions">
            <label className="tb-button tb-button-secondary tb-button-sm" htmlFor={inputId}>
              <ImageUp size={16} aria-hidden />
              <span>
                {t(
                  profile.logoUrl
                    ? 'organization-settings:logoReplace'
                    : 'organization-settings:logoChoose',
                )}
              </span>
            </label>
            <input
              id={inputId}
              className="sr-only"
              type="file"
              accept={LOGO_TYPES.join(',')}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            {profile.logoUrl && (
              <Button size="sm" icon={<Trash2 size={16} aria-hidden />} onClick={onRemove}>
                {t('organization-settings:logoRemove')}
              </Button>
            )}
          </div>
        )}
        {problem && (
          <p role="alert" className="tb-field-error">
            {problem}
          </p>
        )}
      </div>
    </fieldset>
  );
}

function DetailsCard({
  profile,
  busy,
  errors,
  onSave,
  onDirty,
}: {
  onDirty: (dirty: boolean) => void;
  profile: OrganizationProfile;
  busy: boolean;
  errors: Errors;
  onSave: (values: { legalName: string; taxCode: string; billingAddress: string }) => void;
}) {
  const { t } = useTranslation();
  const [legalName, setLegalName] = useState(profile.legalName ?? '');
  const [taxCode, setTaxCode] = useState(profile.taxCode ?? '');
  const [billingAddress, setBillingAddress] = useState(profile.billingAddress ?? '');
  const readOnly = !profile.canEditStatementDetails;
  const changed =
    legalName !== (profile.legalName ?? '') ||
    taxCode !== (profile.taxCode ?? '') ||
    billingAddress !== (profile.billingAddress ?? '');
  useEffect(() => onDirty(changed), [changed, onDirty]);
  return (
    <SettingsCard
      card="details"
      title={t('organization-settings:details')}
      help={t('organization-settings:detailsHelp')}
      readOnlyNote={readOnly ? t('organization-settings:needsMembersOrFinance') : undefined}
    >
      <form
        className="set-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!readOnly) onSave({ legalName, taxCode, billingAddress });
        }}
      >
        <div className="set-fields">
          <TextField
            label={t('organization-settings:legalName')}
            name="legalName"
            value={legalName}
            onChange={setLegalName}
            error={errors.legalName}
            readOnly={readOnly}
            maxLength={200}
          />
          <TextField
            label={t('organization-settings:taxCode')}
            name="taxCode"
            value={taxCode}
            onChange={setTaxCode}
            error={errors.taxCode}
            readOnly={readOnly}
            maxLength={20}
            hint={t('organization-settings:taxCodeHint')}
          />
          <TextField
            label={t('organization-settings:billingAddress')}
            name="billingAddress"
            value={billingAddress}
            onChange={setBillingAddress}
            error={errors.billingAddress}
            readOnly={readOnly}
            maxLength={500}
          />
        </div>
        {!readOnly && (
          <SaveBar dirty={changed} busy={busy} label={t('organization-settings:saveDetails')} />
        )}
      </form>
    </SettingsCard>
  );
}

function ReportingCard({
  profile,
  busy,
  errors,
  onSave,
  onDirty,
}: {
  onDirty: (dirty: boolean) => void;
  profile: OrganizationProfile;
  busy: boolean;
  errors: Errors;
  onSave: (zone: string, currency: ReportingCurrency) => void;
}) {
  const { t } = useTranslation();
  const [zone, setZone] = useState(profile.reportingTimezone);
  const [currency, setCurrency] = useState<ReportingCurrency>(profile.reportingCurrency ?? 'VND');
  const readOnly = !profile.canEditProfile;
  const changed =
    zone !== profile.reportingTimezone || currency !== (profile.reportingCurrency ?? 'VND');
  useEffect(() => onDirty(changed), [changed, onDirty]);
  return (
    <SettingsCard
      card="reporting"
      title={t('organization-settings:reporting')}
      help={t('organization-settings:reportingHelp')}
      readOnlyNote={readOnly ? t('organization-settings:needsMembers') : undefined}
    >
      <form
        className="set-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!readOnly) onSave(zone, currency);
        }}
      >
        <TimezonePicker
          value={zone}
          onChange={setZone}
          disabled={readOnly}
          invalid={!!errors.reportingTimezone}
        />
        {errors.reportingTimezone && (
          <p role="alert" className="tb-field-error">
            {errors.reportingTimezone}
          </p>
        )}
        <div className="tb-field">
          <span className="tb-field-label">{t('organization-settings:displayCurrency')}</span>
          <SegmentedControl<ReportingCurrency>
            label={t('organization-settings:displayCurrency')}
            value={currency}
            onChange={(value) => {
              if (!readOnly) setCurrency(value);
            }}
            options={[
              { value: 'VND', label: t('organization-settings:currencyVnd'), disabled: readOnly },
              { value: 'USD', label: t('organization-settings:currencyUsd'), disabled: readOnly },
            ]}
          />
          <p className="tb-field-hint">{t('organization-settings:displayCurrencyHelp')}</p>
          {errors.reportingCurrency && (
            <p role="alert" className="tb-field-error">
              {errors.reportingCurrency}
            </p>
          )}
        </div>
        {!readOnly && (
          <SaveBar dirty={changed} busy={busy} label={t('organization-settings:saveReporting')} />
        )}
      </form>
    </SettingsCard>
  );
}
