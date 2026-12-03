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

/** Roles that can sign in to the shared dashboard (everyone). Nav and pages vary by role inside it. */
export const DASHBOARD_ROLES = Object.values(UserRole)

export const hasDashboardAccess = (role: string) => (DASHBOARD_ROLES as readonly string[]).includes(role)

/** Run the society: see the Dashboard and Members pages. */
export const STAFF_ROLES = [UserRole.SuperAdmin, UserRole.Admin, UserRole.CommitteeMember] as const

/** Live or work in the society: see Home (their own house, tenants and requests) instead of the Dashboard. */
export const RESIDENT_ROLES = [UserRole.Owner, UserRole.Tenant, UserRole.Security, UserRole.Other] as const

export const isStaffRole = (role: string) => (STAFF_ROLES as readonly string[]).includes(role)

/** Where a role lands after sign-in: Dashboard for staff, Home for everyone else. */
export const homePath = (role: string) => (isStaffRole(role) ? "/dashboard" : "/home")

/** Roles tied to a house: block and house number are required when inviting them. */
export const HOUSE_ROLES = [UserRole.Owner, UserRole.Tenant] as const

export const isHouseRole = (role: string) => (HOUSE_ROLES as readonly string[]).includes(role)

/**
 * Roles that may have houses (one or several): owners and tenants (required when invited), and committee
 * members and admins who live in the society (optional).
 */
export const HOUSE_HOLDER_ROLES = [UserRole.Owner, UserRole.Tenant, UserRole.CommitteeMember, UserRole.Admin] as const

export const canHaveHouses = (role: string) => (HOUSE_HOLDER_ROLES as readonly string[]).includes(role)

/**
 * Which roles each role may invite from the Members page. Roles not listed can't invite anyone.
 * Super admin and admins can invite admins, up to the society's `adminAllowed`.
 */
export const INVITABLE_ROLES: Partial<Record<UserRole, readonly UserRole[]>> = {
  [UserRole.SuperAdmin]: [
    UserRole.Admin,
    UserRole.CommitteeMember,
    UserRole.Owner,
    UserRole.Tenant,
    UserRole.Security,
    UserRole.Other,
  ],
  // Admin invites are also limited by the society's `adminAllowed`.
  [UserRole.Admin]: [UserRole.Admin, UserRole.CommitteeMember, UserRole.Owner, UserRole.Tenant, UserRole.Security, UserRole.Other],
  [UserRole.CommitteeMember]: [UserRole.Owner, UserRole.Tenant, UserRole.Security, UserRole.Other],
  [UserRole.Owner]: [UserRole.Tenant],
}

export const getInvitableRoles = (role: UserRole): readonly UserRole[] => INVITABLE_ROLES[role] ?? []


/** Roles listed on the Members page (everyone in a society). */
export const MEMBER_ROLES = [
  UserRole.Admin,
  UserRole.CommitteeMember,
  UserRole.Owner,
  UserRole.Tenant,
  UserRole.Security,
  UserRole.Other,
] as const
