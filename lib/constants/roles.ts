export enum UserRole {
  SuperAdmin = "super_admin",
  Admin = "admin",
  CommitteeMember = "committee_member",
  Owner = "owner",
  Tenant = "tenant",
  Security = "security",
  Other = "other",
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.SuperAdmin]: "Super Admin",
  [UserRole.Admin]: "Admin",
  [UserRole.CommitteeMember]: "Committee Member",
  [UserRole.Owner]: "Owner",
  [UserRole.Tenant]: "Tenant",
  [UserRole.Security]: "Security",
  [UserRole.Other]: "Other",
}

// Super admin is a platform account, never assignable within a society.
export const USER_ROLE_OPTIONS = Object.values(UserRole)
  .filter((value) => value !== UserRole.SuperAdmin)
  .map((value) => ({
    value,
    label: USER_ROLE_LABELS[value],
  }))

export const SIGNUP_ROLES = [UserRole.Owner, UserRole.Tenant] as const

export const SIGNUP_ROLE_OPTIONS = SIGNUP_ROLES.map((value) => ({
  value,
  label: value === UserRole.Owner ? "Owner" : USER_ROLE_LABELS[value],
}))

/** Roles that can sign in to the shared dashboard. Nav and pages vary by role inside it. */
export const DASHBOARD_ROLES = [UserRole.SuperAdmin, UserRole.Admin, UserRole.CommitteeMember] as const

export const hasDashboardAccess = (role: string) => (DASHBOARD_ROLES as readonly string[]).includes(role)
