import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, LockOpen, RefreshCw, UserCog } from 'lucide-react';
import {
  getAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
  type AdminUser,
} from '../../api/admin';
import { isRequestCanceled } from '../../api/client';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { useToast } from '../../components/feedback/toast-context';
import { useAuth, type UserRole } from '../../features/auth/AuthContext';

import './AdminUsers.css';

const selfHintId = 'admin-users-self-lock-hint';
const roles: UserRole[] = ['STAFF', 'ADMIN'];

function isUserActive(user: AdminUser) {
  return user.isActive ?? user.active;
}

export function AdminUsersPage() {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [pendingLock, setPendingLock] = useState<AdminUser | null>(null);
  const [pendingRole, setPendingRole] = useState<{ user: AdminUser; role: UserRole } | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const activeCount = useMemo(() => users.filter(isUserActive).length, [users]);
  const lockedCount = users.length - activeCount;

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const page = await getAdminUsers(0, 50, signal);
      setUsers(page.content);
    } catch (requestError) {
      if (!isRequestCanceled(requestError)) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : translate('admin:adminUsersPage_khongTheTaiDanhSachNguoiDung'),
        );
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function changeRole(user: AdminUser, role: UserRole) {
    if (role === user.role || savingId) return;
    setSavingId(user.id);
    try {
      const result = await updateAdminUserRole(user.id, role);
      setUsers((current) => current.map((item) => (item.id === user.id ? result.data : item)));
      toast.success(translate('admin:adminUsersPage_daCapNhatVaiTroCho', { arg1: user.fullName }));
    } catch (requestError) {
      toast.error(
        requestError instanceof Error
          ? requestError.message
          : translate('admin:adminUsersPage_khongTheCapNhatVaiTro'),
      );
    } finally {
      setPendingRole(null);
      setSavingId(null);
    }
  }

  async function toggleStatus(user: AdminUser) {
    if (savingId) return;
    setSavingId(user.id);
    try {
      const result = await updateAdminUserStatus(user.id, !isUserActive(user));
      setUsers((current) => current.map((item) => (item.id === user.id ? result.data : item)));
      toast.success(
        t(isUserActive(result.data) ? 'admin:users_unlockedToast' : 'admin:users_lockedToast', {
          name: result.data.fullName,
        }),
      );
    } catch (requestError) {
      toast.error(
        requestError instanceof Error
          ? requestError.message
          : translate('admin:adminUsersPage_khongTheCapNhatTrangThai'),
      );
    } finally {
      setPendingLock(null);
      setSavingId(null);
    }
  }

  function requestStatusChange(user: AdminUser) {
    if (isUserActive(user)) setPendingLock(user);
    else void toggleStatus(user);
  }

  return (
    <>
      <AdminPageHeader
        title={translate('shared:partnerInternalAccounts')}
        actions={
          <button
            className="admin-secondary-action"
            type="button"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw aria-hidden="true" size={16} className={loading ? 'spin' : ''} />
            {translate('admin:adminUsersPage_lamMoi')}
          </button>
        }
      />

      {error ? (
        <div className="admin-notice error" role="alert">
          {error}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => void load()}
          >
            {translate('admin:orderSupportSections_thuLai')}
          </button>
        </div>
      ) : null}

      <p className="admin-users-summary" aria-live="polite">
        <strong>{t('admin:users_accounts', { count: users.length })}</strong>
        <span>{t('admin:users_activeCount', { count: activeCount })}</span>
        <span>{t('admin:users_lockedCount', { count: lockedCount })}</span>
      </p>

      <section className="admin-data-panel">
        {loading ? (
          <div
            className="admin-row-skeleton"
            aria-label={translate('admin:adminUsersPage_dangTaiNguoiDung')}
            aria-live="polite"
          >
            {[1, 2, 3].map((item) => (
              <span key={item} />
            ))}
          </div>
        ) : users.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">{translate('admin:adminUsersPage_nguoiDung')}</th>
                  <th scope="col">{translate('admin:adminUsersPage_vaiTro')}</th>
                  <th scope="col">{translate('admin:adminUsersPage_trangThai')}</th>
                  <th scope="col" className="admin-users-actions">
                    <span className="sr-only">{translate('admin:adminUsersPage_thaoTac')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const active = isUserActive(user);
                  const saving = savingId === user.id;
                  const isSelf = user.id === currentUser?.id;
                  return (
                    <tr key={user.id}>
                      <td>
                        <strong className="admin-table-primary">{user.fullName}</strong>
                        <span className="admin-table-secondary">{user.email}</span>
                        {user.phone && <span className="admin-table-secondary">{user.phone}</span>}
                      </td>
                      <td>
                        <WorkspaceSelect
                          label={`${translate('admin:adminUsersPage_vaiTro')} · ${user.fullName}`}
                          value={user.role}
                          disabled={savingId !== null}
                          onChange={(role) => {
                            if (role !== user.role)
                              setPendingRole({ user, role: role as UserRole });
                          }}
                          options={roles.map((role) => ({
                            value: role,
                            label: translate(`common:role_${role}`),
                          }))}
                        />
                      </td>
                      <td>
                        <span
                          className={`status-badge ${active ? 'badge-success' : 'badge-muted'}`}
                        >
                          {active
                            ? translate('admin:adminUsersPage_hoatDong')
                            : translate('admin:adminUsersPage_daKhoa')}
                        </span>
                      </td>
                      <td className="admin-users-actions">
                        <button
                          className="admin-secondary-action"
                          type="button"
                          disabled={savingId !== null || (active && isSelf)}
                          title={active && isSelf ? t('admin:users_selfLockHint') : undefined}
                          aria-describedby={active && isSelf ? selfHintId : undefined}
                          onClick={() => requestStatusChange(user)}
                        >
                          {saving ? (
                            <RefreshCw aria-hidden="true" size={15} className="spin" />
                          ) : active ? (
                            <Lock aria-hidden="true" size={15} />
                          ) : (
                            <LockOpen aria-hidden="true" size={15} />
                          )}
                          {active ? t('admin:users_lock') : t('admin:users_unlock')}
                        </button>
                        {active && isSelf && (
                          <span id={selfHintId} className="admin-table-secondary">
                            {t('admin:users_selfLockHint')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ops-empty">
            <UserCog aria-hidden="true" size={28} />
            <h2>{translate('admin:adminUsersPage_chuaCoNguoiDung')}</h2>
            <p>{translate('admin:adminUsersPage_taiKhoanSeXuatHienSauKhi')}</p>
          </div>
        )}
      </section>
      {users.length >= 50 && <p className="admin-table-secondary">{t('admin:users_limitNote')}</p>}
      {pendingLock ? (
        <AdminConfirmDialog
          title={t('admin:users_lockConfirmTitle', { name: pendingLock.fullName })}
          description={t('admin:users_lockConfirmBody', { name: pendingLock.fullName })}
          confirmLabel={t('admin:users_lock')}
          loading={savingId !== null}
          onConfirm={() => void toggleStatus(pendingLock)}
          onClose={() => setPendingLock(null)}
        />
      ) : null}
      {pendingRole ? (
        <AdminConfirmDialog
          title={translate('admin:ops_usersRoleConfirmTitle')}
          description={translate('admin:ops_usersRoleConfirmBody', {
            name: pendingRole.user.fullName,
            role: translate(`common:role_${pendingRole.role}`),
          })}
          confirmLabel={translate('admin:ops_usersRoleConfirm')}
          destructive={pendingRole.role !== 'ADMIN' ? false : true}
          loading={savingId !== null}
          onConfirm={() => void changeRole(pendingRole.user, pendingRole.role)}
          onClose={() => setPendingRole(null)}
        />
      ) : null}
    </>
  );
}
