/**
 * Admin: full access, including deleting records and managing admin accounts.
 * Standard: can add and edit records, but cannot delete anything or manage accounts.
 * Older role names in the database (Super Admin, Finance Admin, ...) are read as Admin.
 */
export const ADMIN_ACCOUNT_ROLES = ['Admin', 'Standard'] as const;

export const ADMIN_ACCOUNT_STATUSES = ['Active', 'Inactive'] as const;

export type AdminAccountRole = (typeof ADMIN_ACCOUNT_ROLES)[number];
export type AdminAccountStatus = (typeof ADMIN_ACCOUNT_STATUSES)[number];

export const DEFAULT_ADMIN_ACCOUNT_ROLE: AdminAccountRole = 'Admin';
export const DEFAULT_ADMIN_ACCOUNT_STATUS: AdminAccountStatus = 'Active';

/** Whether this role may delete records and manage admin accounts. */
export function isFullAdmin(role: string | null | undefined) {
  return role !== 'Standard';
}
