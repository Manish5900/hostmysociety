/** Society status, stored as this string in `societies.status`. */
export const SOCIETY_STATUS = {
  ACTIVE: "active",
  INACTIVE: "inactive",
  /** Onboarded, but no admin has signed in yet. */
  INVITED: "invited",
} as const

export type SocietyStatus = (typeof SOCIETY_STATUS)[keyof typeof SOCIETY_STATUS]

export const SOCIETY_STATUS_LABELS: Record<SocietyStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  invited: "Invitation Sent",
}

/** Statuses the super admin can set by hand. `invited` is set automatically on onboarding. */
export const MANUAL_SOCIETY_STATUSES = [SOCIETY_STATUS.ACTIVE, SOCIETY_STATUS.INACTIVE] as const
export type ManualSocietyStatus = (typeof MANUAL_SOCIETY_STATUSES)[number]

/** Society admin status, derived from the account (not stored). Invitations are always per admin. */
export const ADMIN_STATUS = {
  /** Has signed in. */
  ACTIVE: "active",
  /** Invitation sent, not signed in yet. */
  PENDING: "pending",
  /** The invitation email couldn't be sent. */
  EMAIL_FAILED: "email_failed",
  /** Account deactivated. */
  INACTIVE: "inactive",
} as const

export type AdminStatus = (typeof ADMIN_STATUS)[keyof typeof ADMIN_STATUS]

export const ADMIN_STATUS_LABELS: Record<AdminStatus, string> = {
  active: "Active",
  pending: "Pending",
  email_failed: "Email failed",
  inactive: "Inactive",
}

/** Invitation status of an invited account (admin or member), derived from the account. */
export const accountStatus = (user: {
  isActive?: boolean | null
  lastLoginAt?: Date | null
  inviteEmailFailed?: boolean | null
}): AdminStatus =>
  !user.isActive
    ? ADMIN_STATUS.INACTIVE
    : user.lastLoginAt
      ? ADMIN_STATUS.ACTIVE
      : user.inviteEmailFailed
        ? ADMIN_STATUS.EMAIL_FAILED
        : ADMIN_STATUS.PENDING
