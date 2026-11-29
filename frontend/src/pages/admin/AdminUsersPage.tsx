import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck, UserCog } from 'lucide-react';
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
import type { UserRole } from '../../features/auth/AuthContext';

const roles: UserRole[] = ['STAFF', 'ADMIN'];

function isUserActive(user: AdminUser) {
  return user.isActive ?? user.active;
}

export function AdminUsersPage() {
  useTranslation();
  const toast = useToast();
  const [pendingRole, setPendingRole] = useState<{ user: AdminUser; role: UserRole } | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const activeCount = useMemo(() => users.filter(isUserActive).length, [users]);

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
        translate('admin:adminUsersPage_hien', {
          arg1: result.data.fullName,
          arg2: isUserActive(result.data)
            ? translate('admin:adminUsersPage_dangHoatDong')
            : translate('admin:adminUsersPage_daBiKhoa'),
        }),
      );
    } catch (requestError) {
      toast.error(
        requestError instanceof Error
          ? requestError.message
          : translate('admin:adminUsersPage_khongTheCapNhatTrangThai'),
      );
    } finally {
      setSavingId(null);
    }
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

      <p className="operations-dashboard-caption">{translate('admin:ops_usersRolesHelp')}</p>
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

      <div className="admin-toolbar">
        <div>
          <strong className="admin-table-primary">
            {users.length} {translate('admin:adminUsersPage_taiKhoan')}
          </strong>
          <span className="admin-table-secondary">
            {activeCount} {translate('admin:adminUsersPage_dangHoatDong')}
          </span>
        </div>
      </div>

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
                  <th>{translate('admin:adminUsersPage_nguoiDung')}</th>
                  <th>{translate('admin:adminUsersPage_vaiTro')}</th>
                  <th>{translate('admin:adminUsersPage_trangThai')}</th>
                  <th>
                    <span className="sr-only">{translate('admin:adminUsersPage_thaoTac')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const active = isUserActive(user);
                  const saving = savingId === user.id;
                  return (
                    <tr key={user.id}>
                      <td>
                        <strong className="admin-table-primary">{user.fullName}</strong>
                        <span className="admin-table-secondary">{user.email}</span>
                        <span className="admin-table-secondary">{user.phone}</span>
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
                          options={roles.map((role) => ({ value: role, label: role }))}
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
                      <td>
                        <button
                          className="admin-secondary-action"
                          type="button"
                          disabled={savingId !== null}
                          onClick={() => void toggleStatus(user)}
                        >
                          {saving ? (
                            <RefreshCw aria-hidden="true" size={15} className="spin" />
                          ) : active ? (
                            <UserCog aria-hidden="true" size={15} />
                          ) : (
                            <ShieldCheck aria-hidden="true" size={15} />
                          )}
                          {active
                            ? translate('admin:adminUsersPage_khoa')
                            : translate('admin:adminUsersPage_moKhoa')}
                        </button>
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
      {pendingRole ? (
        <AdminConfirmDialog
          title={translate('admin:ops_usersRoleConfirmTitle')}
          description={translate('admin:ops_usersRoleConfirmBody', {
            name: pendingRole.user.fullName,
            role: pendingRole.role,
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
