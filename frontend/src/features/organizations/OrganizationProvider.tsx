import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Building2, Mail, LifeBuoy, Lock, UserPlus } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { setRequestOrganization } from '../../api/client';
import {
  getOrganizationMemberships,
  organizationGrantLabels,
  type OrganizationGrant,
  type OrganizationMembership,
} from '../../api/organizations';
import { useThemePreference } from '../../hooks/useThemePreference';
import { useAuth } from '../auth/AuthContext';
import { DetailSkeleton } from '../../components/feedback/Skeleton';
import { AccessState, Button, ButtonLink } from '../../components/ui';
import { supportEmail } from './supportEmail';

type OrganizationContextValue = {
  memberships: OrganizationMembership[];
  selected: OrganizationMembership | undefined;
  loading: boolean;
  error: string;
  choose: (id: string) => void;
  reload: (preferred?: string) => Promise<void>;
};

const OrganizationContext = createContext<OrganizationContextValue | null>(null);

export function OrganizationProvider({ children }: { children: ReactNode }) {
  useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const storageKey = `ticketbox.organization.${user?.id}`;
  const [memberships, setMemberships] = useState<OrganizationMembership[]>([]);
  const [selectedId, setSelectedId] = useState(() => sessionStorage.getItem(storageKey) ?? '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const selected = memberships.find((membership) => membership.id === selectedId);

  const reload = useCallback(
    async (preferred?: string) => {
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setLoading(true);
      setError('');
      try {
        const next = await getOrganizationMemberships(controller.signal);
        if (controller.signal.aborted) return;
        const wanted =
          preferred ??
          new URLSearchParams(window.location.search).get('organization') ??
          sessionStorage.getItem(storageKey);
        const id = next.find((organization) => organization.id === wanted)?.id ?? next[0]?.id ?? '';
        setMemberships(next);
        setSelectedId(id);
        if (id) sessionStorage.setItem(storageKey, id);
        else sessionStorage.removeItem(storageKey);
      } catch (failure) {
        if (controller.signal.aborted) return;
        setMemberships([]);
        setError(
          failure instanceof Error
            ? failure.message
            : translate('shared:organizationProvider_khongTheTaiDanhSachToChuc'),
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [storageKey],
  );

  useEffect(() => {
    void reload();
    return () => pending.current?.abort();
  }, [reload]);

  // A deep link (?organization=<id>) selects that organization, then leaves the URL.
  const requested = searchParams.get('organization');
  useEffect(() => {
    if (!requested || loading) return;
    if (memberships.some((membership) => membership.id === requested)) {
      sessionStorage.setItem(storageKey, requested);
      setSelectedId(requested);
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('organization');
        return next;
      },
      { replace: true },
    );
  }, [requested, loading, memberships, storageKey, setSearchParams]);

  useLayoutEffect(() => {
    setRequestOrganization(selected?.id ?? null);
    return () => setRequestOrganization(null);
  }, [selected?.id]);

  function choose(id: string) {
    if (!memberships.some((membership) => membership.id === id)) return;
    sessionStorage.setItem(storageKey, id);
    setSelectedId(id);
  }

  return (
    <OrganizationContext.Provider value={{ memberships, selected, loading, error, choose, reload }}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  return useContext(OrganizationContext);
}

/** Centres an access state on a bare page, for the screens that show before the workspace shell exists. */
function StandaloneAccess({ children }: { children: ReactNode }) {
  const { theme } = useThemePreference();
  return (
    <div className="tb-app tb-standalone" data-theme={theme}>
      <main>{children}</main>
    </div>
  );
}

/**
 * Explains a locked section: names the permission(s) needed (any one is enough), says who can grant it, and
 * offers the organizations where the user already has it. Shared by every guarded route.
 */
export function GrantAccessState({
  grants,
  title,
  description,
  switchTo,
  backTo = '/organizer',
}: {
  grants: OrganizationGrant[];
  title?: string;
  description?: ReactNode;
  /** Where to go after the user picks another organization; by default they stay on the page. */
  switchTo?: string;
  /** The "back" link target; null hides it (for example on the overview itself). */
  backTo?: string | null;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const organization = useOrganization();
  const navigate = useNavigate();
  const selected = organization?.selected;
  const eligible =
    organization?.memberships.filter(
      (membership) =>
        membership.id !== selected?.id && grants.some((grant) => membership.grants.includes(grant)),
    ) ?? [];

  if (organization?.error)
    return (
      <AccessState
        tone="danger"
        role="alert"
        icon={<Building2 size={22} />}
        title={t('shared:noOrgLoadErrorTitle')}
        description={organization.error}
        actions={
          <Button onClick={() => void organization.reload()}>
            {t('shared:publicationPanel_kiemTraLai')}
          </Button>
        }
      />
    );

  return (
    <AccessState
      icon={<Lock size={22} />}
      title={title ?? t('shared:accessGrantTitle')}
      description={
        description ??
        (selected
          ? t('shared:accessGrantBody', { organization: selected.name })
          : t('shared:organizationProvider_toChucDangChonChuaCapQuyen'))
      }
      needs={grants.map((grant) => organizationGrantLabels[grant])}
      hint={
        selected && !selected.support
          ? t('shared:accessAskManager', { organization: selected.name })
          : undefined
      }
      actions={
        <>
          {backTo ? (
            <ButtonLink to={backTo} variant="secondary">
              {t('shared:organizationProvider_veTongQuanToChuc')}
            </ButtonLink>
          ) : null}
          {user?.role === 'ADMIN' ? (
            <ButtonLink to="/admin/organizations" variant="secondary">
              {t('performances:manageOrganizations')}
            </ButtonLink>
          ) : null}
        </>
      }
    >
      {eligible.length > 0 ? (
        <div className="tb-access-switch">
          <p>{t('shared:accessSwitchOrganization')}</p>
          <div className="tb-access-actions">
            {eligible.map((membership) => (
              <Button
                key={membership.id}
                icon={<Building2 size={16} aria-hidden="true" />}
                onClick={() => {
                  organization?.choose(membership.id);
                  if (switchTo) navigate(switchTo);
                }}
              >
                {membership.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </AccessState>
  );
}

export function RequireOrganizationMembership({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const organization = useOrganization();
  const { logout, user } = useAuth();
  if (organization?.loading)
    return (
      <StandaloneAccess>
        <DetailSkeleton rows={2} label={t('shared:organizationProvider_dangTaiQuyenCuaToChuc')} />
      </StandaloneAccess>
    );
  if (organization?.selected) return <>{children}</>;
  const signOut = (
    <Button
      onClick={() => {
        void logout();
      }}
    >
      {t('shared:operationsLayout_dangXuat')}
    </Button>
  );
  if (user?.role === 'ADMIN' && !organization?.error)
    return (
      <StandaloneAccess>
        <AccessState
          icon={<Building2 size={22} />}
          title={t('shared:supportNoOrganizationTitle')}
          description={t('shared:supportNoOrganizationBody')}
          actions={
            <ButtonLink variant="primary" to="/admin/organizations">
              {t('shared:supportNoOrganizationAction')}
            </ButtonLink>
          }
        />
      </StandaloneAccess>
    );
  if (organization?.error)
    return (
      <StandaloneAccess>
        <AccessState
          tone="danger"
          role="alert"
          icon={<Building2 size={22} />}
          title={t('shared:noOrgLoadErrorTitle')}
          description={organization.error}
          actions={
            <>
              <Button variant="primary" onClick={() => void organization.reload()}>
                {t('shared:publicationPanel_kiemTraLai')}
              </Button>
              {signOut}
            </>
          }
        />
      </StandaloneAccess>
    );
  return (
    <StandaloneAccess>
      <AccessState
        icon={<Building2 size={22} />}
        title={t('shared:partnerNoMembership')}
        description={t('shared:noOrgDescription')}
        actions={
          <>
            {supportEmail ? (
              <a className="tb-button tb-button-secondary" href={`mailto:${supportEmail}`}>
                <Mail size={16} aria-hidden="true" />
                <span>{t('shared:noOrgContact')}</span>
              </a>
            ) : null}
            {signOut}
          </>
        }
      >
        <ul className="tb-access-steps">
          <li>
            <UserPlus size={18} aria-hidden="true" />
            {t('shared:noOrgStepInvite')}
          </li>
          <li>
            <LifeBuoy size={18} aria-hidden="true" />
            {t('shared:noOrgStepPartner')}
          </li>
        </ul>
      </AccessState>
    </StandaloneAccess>
  );
}

export function RequireOrganizationGrant({
  grant,
  children,
  fallback,
}: {
  /** The permission that opens the section; a list means any one of them is enough. */
  grant: OrganizationGrant | OrganizationGrant[];
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { t } = useTranslation();
  const organization = useOrganization();
  const grants = Array.isArray(grant) ? grant : [grant];
  if (organization?.loading)
    return (
      <DetailSkeleton rows={2} label={t('shared:organizationProvider_dangTaiQuyenCuaToChuc')} />
    );
  if (grants.some((entry) => organization?.selected?.grants.includes(entry)))
    return <>{children}</>;
  if (fallback) return <>{fallback}</>;
  return <GrantAccessState grants={grants} />;
}
