import { apiCommand, apiGet } from '../client';
import type { Page } from '../concerts';
import type { UserRole } from '../../features/auth/AuthContext';

export type AdminUser = {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: UserRole;
  active: boolean;
  isActive?: boolean;
  /** Missing until the account has signed in. */
  lastSignInAt?: string | null;
  /** Admin list only: at most 5 memberships; organizationCount is the full number.
   * `role` is derived from grants: MANAGER (members), STAFF (admission only) or MEMBER. */
  organizations?: { id: string; name: string; role: string }[];
  organizationCount?: number;
};

// ---- Admin User Management ----

export type AdminUserFilters = { q?: string; role?: UserRole; active?: boolean };

/** Without filters this lists staff accounts; a search text without a role looks across every role. */
export function getAdminUsers(
  page = 0,
  size = 20,
  signal?: AbortSignal,
  filters: AdminUserFilters = {},
) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (filters.q) params.set('q', filters.q);
  if (filters.role) params.set('role', filters.role);
  if (filters.active !== undefined) params.set('active', String(filters.active));
  return apiGet<Page<AdminUser>>(`/api/admin/users?${params}`, signal);
}

export function getAdminUser(userId: string, signal?: AbortSignal) {
  return apiGet<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}`, signal);
}

export function updateAdminUserRole(userId: string, role: UserRole) {
  return apiCommand<AdminUser>('put', `/api/admin/users/${encodeURIComponent(userId)}/role`, {
    role,
  });
}

export function updateAdminUserStatus(userId: string, isActive: boolean) {
  return apiCommand<AdminUser>('put', `/api/admin/users/${encodeURIComponent(userId)}/status`, {
    isActive,
  });
}
