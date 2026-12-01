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
import { Link, useSearchParams } from 'react-router-dom';
import { setRequestOrganization } from '../../api/client';
import {
  getOrganizationMemberships,
  type OrganizationGrant,
  type OrganizationMembership,
} from '../../api/organizations';
import { useAuth } from '../auth/AuthContext';
import { AuthLayout } from '../../components/layout/AuthLayout';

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

export function RequireOrganizationMembership({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const organization = useOrganization();
  const { logout, user } = useAuth();
  if (organization?.loading)
    return (
      <p className="buyer-state" role="status">
        {t('shared:organizationProvider_dangTaiQuyenCuaToChuc')}
      </p>
    );
  if (organization?.selected) return <>{children}</>;
  if (user?.role === 'ADMIN' && !organization?.error)
    return (
      <AuthLayout title={t('shared:supportNoOrganizationTitle')}>
        <p>{t('shared:supportNoOrganizationBody')}</p>
        <Link className="button button-secondary" to="/admin/organizations">
          {t('shared:supportNoOrganizationAction')}
        </Link>
      </AuthLayout>
    );
  return (
    <AuthLayout title={t('shared:partnerNoMembership')}>
      {organization?.error ? <p role="alert">{organization.error}</p> : null}
      {organization?.error ? (
        <button className="button button-secondary" onClick={() => void organization.reload()}>
          {t('shared:publicationPanel_kiemTraLai')}
        </button>
      ) : null}
      <button
        className="button button-secondary"
        onClick={() => {
          void logout();
        }}
      >
        {t('shared:operationsLayout_dangXuat')}
      </button>
    </AuthLayout>
  );
}

export function RequireOrganizationGrant({
  grant,
  children,
  fallback,
}: {
  grant: OrganizationGrant;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  useTranslation();
  const organization = useOrganization();
  if (organization?.loading)
    return <p role="status">{translate('shared:organizationProvider_dangTaiQuyenCuaToChuc')}</p>;
  if (organization?.selected?.grants.includes(grant)) return <>{children}</>;
  if (fallback) return <>{fallback}</>;
  return (
    <div className="admin-empty-state">
      <p role="status">{translate('shared:organizationProvider_toChucDangChonChuaCapQuyen')}</p>
      <Link className="admin-secondary-action" to="/organizer">
        {translate('shared:organizationProvider_veTongQuanToChuc')}
      </Link>
    </div>
  );
}
