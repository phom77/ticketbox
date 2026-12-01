import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
  type AdminUser,
} from '../../api/admin';
import { isRequestCanceled } from '../../api/client';
import type { Page } from '../../api/concerts';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { ActionMenu } from '../../components/admin/ActionMenu';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type DataTableColumn } from '../../components/admin/DataTable';
import { FilterBar, type FilterChip } from '../../components/admin/FilterBar';
import { StatusBadge } from '../../components/admin/StatusBadge';
import type { BadgeTone } from '../../components/admin/statusTones';
import { useToast } from '../../components/feedback/toast-context';
import { useAuth, type UserRole } from '../../features/auth/AuthContext';

const PAGE_SIZE = 20;
const filterRoles: UserRole[] = ['ADMIN', 'STAFF', 'ORGANIZER', 'AUDIENCE'];
const assignableRoles: UserRole[] = ['STAFF', 'ADMIN'];
const roleTones: Record<UserRole, BadgeTone> = {
  ADMIN: 'danger',
  STAFF: 'info',
  ORGANIZER: 'warning',
  AUDIENCE: 'neutral',
};

const isActive = (user: AdminUser) => user.isActive ?? user.active;

/** Accounts: search, role and status filters, a role badge, and confirmed role and lock changes. */
export function AdminUsersPage() {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Page<AdminUser> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [roleDialog, setRoleDialog] = useState<{ user: AdminUser; role: UserRole } | null>(null);
  const [statusDialog, setStatusDialog] = useState<AdminUser | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setFailed(false);
    getAdminUsers(page, PAGE_SIZE, controller.signal, {
      q: search.trim() || undefined,
      role: (role || undefined) as UserRole | undefined,
      active: status ? status === 'active' : undefined,
    })
      .then((loaded) => {
        if (!controller.signal.aborted) setResult(loaded);
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceled(error)) setFailed(true);
      });
    return () => controller.abort();
  }, [search, role, status, page, attempt]);

  const filtered = Boolean(search.trim() || role || status);
  const clearAll = useCallback(() => {
    setSearch('');
    setRole('');
    setStatus('');
    setPage(0);
  }, []);

  const replaceUser = (updated: AdminUser) =>
    setResult((current) =>
      current
        ? {
            ...current,
            content: current.content.map((item) => (item.id === updated.id ? updated : item)),
          }
        : current,
    );

  async function changeRole() {
    if (!roleDialog || busy) return;
    setBusy(true);
    try {
      const updated = await updateAdminUserRole(roleDialog.user.id, roleDialog.role);
      replaceUser(updated.data);
      toast.success(t('admin-orders:roleChanged', { name: roleDialog.user.fullName }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('admin-orders:roleChangeFailed'));
    } finally {
      setBusy(false);
      setRoleDialog(null);
    }
  }

  async function changeStatus() {
    if (!statusDialog || busy) return;
    setBusy(true);
    try {
      const updated = await updateAdminUserStatus(statusDialog.id, !isActive(statusDialog));
      replaceUser(updated.data);
      toast.success(
        t(isActive(updated.data) ? 'admin:users_unlockedToast' : 'admin:users_lockedToast', {
          name: updated.data.fullName,
        }),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('admin-orders:statusChangeFailed'));
    } finally {
      setBusy(false);
      setStatusDialog(null);
    }
  }

  const chips: FilterChip[] = [
    role && {
      key: 'role',
      label: t(`common:role_${role}`),
      onRemove: () => setRole(''),
    },
    status && {
      key: 'status',
      label: t(status === 'active' ? 'admin-orders:statusActive' : 'admin-orders:statusLocked'),
      onRemove: () => setStatus(''),
    },
  ].filter((chip): chip is FilterChip => Boolean(chip));

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: 'user',
      header: t('admin-orders:colUser'),
      cell: (user) => (
        <>
          <strong className="admin-table-primary">
            {user.fullName}
            {user.id === currentUser?.id ? ` (${t('admin-orders:you')})` : ''}
          </strong>
          <span className="admin-table-secondary">{user.email}</span>
          {user.phone ? <span className="admin-table-secondary">{user.phone}</span> : null}
        </>
      ),
    },
    {
      key: 'role',
      header: t('admin-orders:colRole'),
      cell: (user) => (
        <StatusBadge tone={roleTones[user.role] ?? 'neutral'}>
          {t(`common:role_${user.role}`, { defaultValue: user.role })}
        </StatusBadge>
      ),
    },
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (user) => (
        <StatusBadge tone={isActive(user) ? 'success' : 'neutral'}>
          {t(isActive(user) ? 'admin-orders:statusActive' : 'admin-orders:statusLocked')}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (user) => {
        const self = user.id === currentUser?.id;
        const canChangeRole = !self && assignableRoles.includes(user.role);
        const canLock = !(self && isActive(user));
        return (
          <>
            {self ? (
              <span className="admin-table-secondary">{t('admin:users_selfLockHint')}</span>
            ) : null}
            <ActionMenu<string>
              variant="overflow"
              label={t('admin-orders:userActions')}
              ariaLabel={t('admin-orders:userActionsFor', { name: user.fullName })}
              options={[
                { value: 'role', label: t('admin-orders:changeRole'), disabled: !canChangeRole },
                {
                  value: 'status',
                  label: isActive(user) ? t('admin:users_lock') : t('admin:users_unlock'),
                  disabled: !canLock,
                  destructive: isActive(user),
                },
              ]}
              onSelect={(action) => {
                if (action === 'role')
                  setRoleDialog({
                    user,
                    role: assignableRoles.find((value) => value !== user.role) ?? 'STAFF',
                  });
                else setStatusDialog(user);
              }}
            />
          </>
        );
      },
    },
  ];

  return (
    <>
      <AdminPageHeader
        title={t('admin-orders:usersTitle')}
        description={t('admin-orders:usersDescription')}
      />
      <FilterBar
        search={{
          value: search,
          onChange: (value) => {
            setSearch(value);
            setPage(0);
          },
          label: t('admin-orders:usersSearchLabel'),
          placeholder: t('admin-orders:usersSearchPlaceholder'),
        }}
        chips={chips}
        onClearAll={clearAll}
      >
        <div className="ops-field ops-field-select">
          <WorkspaceSelect
            label={t('admin-orders:filterRole')}
            value={role}
            onChange={(value) => {
              setRole(value);
              setPage(0);
            }}
            options={[
              { value: '', label: t('admin-orders:allStaffRoles') },
              ...filterRoles.map((value) => ({ value, label: t(`common:role_${value}`) })),
            ]}
          />
        </div>
        <div className="ops-field ops-field-select">
          <WorkspaceSelect
            label={t('admin-orders:filterAccountStatus')}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(0);
            }}
            options={[
              { value: '', label: t('admin-orders:allStatuses') },
              { value: 'active', label: t('admin-orders:statusActive') },
              { value: 'locked', label: t('admin-orders:statusLocked') },
            ]}
          />
        </div>
      </FilterBar>
      {failed ? (
        <div className="admin-notice error" role="alert">
          {t('admin-orders:usersLoadFailed')}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t('admin-orders:retry')}
          </button>
        </div>
      ) : (
        <DataTable<AdminUser>
          caption={t('admin-orders:usersTitle')}
          columns={columns}
          rows={result?.content ?? []}
          rowKey={(user) => user.id}
          loading={!result}
          filtered={filtered}
          empty={<p>{t('admin-orders:usersEmpty')}</p>}
          onClearFilters={clearAll}
          pagination={
            result
              ? {
                  page: result.number ?? page,
                  size: result.size || PAGE_SIZE,
                  total: result.totalElements ?? result.content.length,
                  onPageChange: setPage,
                }
              : undefined
          }
        />
      )}
      {roleDialog ? (
        <AdminConfirmDialog
          title={t('admin-orders:roleDialogTitle', { name: roleDialog.user.fullName })}
          description={t('admin-orders:roleDialogBody', {
            name: roleDialog.user.fullName,
            role: t(`common:role_${roleDialog.role}`),
          })}
          confirmLabel={t('admin-orders:roleDialogConfirm')}
          destructive={roleDialog.role === 'ADMIN'}
          loading={busy}
          onConfirm={() => void changeRole()}
          onClose={() => setRoleDialog(null)}
        >
          <WorkspaceSelect
            label={t('admin-orders:newRole')}
            value={roleDialog.role}
            onChange={(value) => setRoleDialog({ ...roleDialog, role: value as UserRole })}
            options={assignableRoles
              .filter((value) => value !== roleDialog.user.role)
              .map((value) => ({ value, label: t(`common:role_${value}`) }))}
          />
        </AdminConfirmDialog>
      ) : null}
      {statusDialog ? (
        <AdminConfirmDialog
          title={
            isActive(statusDialog)
              ? t('admin:users_lockConfirmTitle', { name: statusDialog.fullName })
              : t('admin-orders:unlockTitle', { name: statusDialog.fullName })
          }
          description={
            isActive(statusDialog)
              ? t('admin:users_lockConfirmBody', { name: statusDialog.fullName })
              : t('admin-orders:unlockBody', { name: statusDialog.fullName })
          }
          confirmLabel={isActive(statusDialog) ? t('admin:users_lock') : t('admin:users_unlock')}
          destructive={isActive(statusDialog)}
          loading={busy}
          onConfirm={() => void changeStatus()}
          onClose={() => setStatusDialog(null)}
        />
      ) : null}
    </>
  );
}
