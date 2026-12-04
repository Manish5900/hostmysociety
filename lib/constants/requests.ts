import { USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"

/** Status of a request, stored in `requests.status`. */
export const REQUEST_STATUS = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const

export type RequestStatus = (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS]

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
}

/** Entries in a request's history log (`requests.history[].action`). */
export const REQUEST_LOG_ACTION = {
  CREATED: "created",
  /** The requester changed their open request (e.g. a different house number). */
  UPDATED: "updated",
  /** The requester or a reviewer edited the pending request; `reason` lists what changed. */
  EDITED: "edited",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const

export type RequestLogAction = (typeof REQUEST_LOG_ACTION)[keyof typeof REQUEST_LOG_ACTION]

export const REQUEST_LOG_ACTION_LABELS: Record<RequestLogAction, string> = {
  created: "Requested",
  updated: "Request updated",
  edited: "Edited",
  approved: "Approved",
  rejected: "Rejected",
}

/** What a request asks for, stored in `requests.type`. */
export const REQUEST_TYPE = {
  /** A member adds their block/wing and house number for the first time. */
  HOUSE_ADD: "house_add",
  /** A member changes their verified house. */
  HOUSE_CHANGE: "house_change",
  ADD_OWNER: "add_owner",
  ADD_TENANT: "add_tenant",
  ADD_SECURITY: "add_security",
  ADD_OTHER: "add_other",
  /** Log only: committee members are added directly by super admin / admin. */
  ADD_COMMITTEE_MEMBER: "add_committee_member",
  /** Log only: admins are added directly by super admin / admin. */
  ADD_ADMIN: "add_admin",
  REMOVE_OWNER: "remove_owner",
  REMOVE_TENANT: "remove_tenant",
  /** The owner of a house is replaced by a new person. */
  CHANGE_OWNER: "change_owner",
  /** The tenant of a house is replaced by a new person. */
  CHANGE_TENANT: "change_tenant",
  OCCUPANCY_CHANGE: "occupancy_change",
} as const

export type RequestType = (typeof REQUEST_TYPE)[keyof typeof REQUEST_TYPE]

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  house_add: "House add",
  house_change: "House change",
  add_owner: "Add owner",
  add_tenant: "Add tenant",
  add_security: "Add security",
  add_other: "Add other",
  add_committee_member: "Add committee member",
  add_admin: "Add admin",
  remove_owner: "Remove owner",
  remove_tenant: "Remove tenant",
  change_owner: "Change owner",
  change_tenant: "Change tenant",
  occupancy_change: "Occupancy change",
}

export const HOUSE_REQUEST_TYPES = [REQUEST_TYPE.HOUSE_ADD, REQUEST_TYPE.HOUSE_CHANGE] as const
export const ADD_REQUEST_TYPES = [
  REQUEST_TYPE.ADD_OWNER,
  REQUEST_TYPE.ADD_TENANT,
  REQUEST_TYPE.ADD_SECURITY,
  REQUEST_TYPE.ADD_OTHER,
  REQUEST_TYPE.ADD_COMMITTEE_MEMBER,
  REQUEST_TYPE.ADD_ADMIN,
] as const
export const REMOVE_REQUEST_TYPES = [REQUEST_TYPE.REMOVE_OWNER, REQUEST_TYPE.REMOVE_TENANT] as const
export const CHANGE_REQUEST_TYPES = [REQUEST_TYPE.CHANGE_OWNER, REQUEST_TYPE.CHANGE_TENANT] as const

/** Request type for adding someone with this role. */
export const addRequestType = (role: string): RequestType | null =>
  ({
    [UserRole.Owner]: REQUEST_TYPE.ADD_OWNER,
    [UserRole.Tenant]: REQUEST_TYPE.ADD_TENANT,
    [UserRole.Security]: REQUEST_TYPE.ADD_SECURITY,
    [UserRole.Other]: REQUEST_TYPE.ADD_OTHER,
    [UserRole.CommitteeMember]: REQUEST_TYPE.ADD_COMMITTEE_MEMBER,
    [UserRole.Admin]: REQUEST_TYPE.ADD_ADMIN,
  })[role] ?? null

const ALL_REQUEST_TYPES = Object.values(REQUEST_TYPE)

/**
 * Request types each role may raise. Owners only act on their own house (and its tenants);
 * committee members may raise every other type. Super admin and admin never need approval:
 * their requests are applied straight away and logged as approved by them.
 */
export const REQUEST_TYPES_BY_ROLE: Record<UserRole, readonly RequestType[]> = {
  [UserRole.SuperAdmin]: ALL_REQUEST_TYPES,
  [UserRole.Admin]: ALL_REQUEST_TYPES,
  // Every type except adding committee members and admins, which only super admin / admin do.
  [UserRole.CommitteeMember]: ALL_REQUEST_TYPES.filter(
    (type) => type !== REQUEST_TYPE.ADD_COMMITTEE_MEMBER && type !== REQUEST_TYPE.ADD_ADMIN
  ),
  [UserRole.Owner]: [
    REQUEST_TYPE.HOUSE_ADD,
    REQUEST_TYPE.HOUSE_CHANGE,
    REQUEST_TYPE.OCCUPANCY_CHANGE,
    REQUEST_TYPE.ADD_TENANT,
    REQUEST_TYPE.CHANGE_TENANT,
    REQUEST_TYPE.REMOVE_TENANT,
    REQUEST_TYPE.CHANGE_OWNER,
  ],
  [UserRole.Tenant]: HOUSE_REQUEST_TYPES,
  [UserRole.Security]: HOUSE_REQUEST_TYPES,
  [UserRole.Other]: HOUSE_REQUEST_TYPES,
}

export const canRaiseRequest = (role: string, type: RequestType) =>
  (REQUEST_TYPES_BY_ROLE[role as UserRole] ?? []).includes(type)

/** Who lives in an owner's house, stored on the owner as `occupancy`. */
export const OCCUPANCY = {
  OWNER_OCCUPIED: "owner_occupied",
  RENTED: "rented",
  VACANT: "vacant",
} as const

export type Occupancy = (typeof OCCUPANCY)[keyof typeof OCCUPANCY]

export const OCCUPANCY_LABELS: Record<Occupancy, string> = {
  owner_occupied: "Owner-occupied",
  rented: "Rented",
  vacant: "Vacant",
}

/** Roles that approve or reject requests in their society (super admin: any society). */
export const REQUEST_REVIEWER_ROLES = [UserRole.SuperAdmin, UserRole.Admin, UserRole.CommitteeMember] as const

export const isRequestReviewer = (role: string) => (REQUEST_REVIEWER_ROLES as readonly string[]).includes(role)

/** Roles whose own adds, removals and changes apply straight away (no request to approve). */
export const DIRECT_ACTION_ROLES = [UserRole.SuperAdmin, UserRole.Admin] as const

export const actsDirectly = (role: string) => (DIRECT_ACTION_ROLES as readonly string[]).includes(role)

/** Every society role can ask for its house details to be set; the super admin has no house. */
export const canRequestHouse = (role: string) => role !== UserRole.SuperAdmin

/**
 * How a person acting on a request is shown: "Super Admin" for any super admin (account or API key),
 * otherwise their name and, with `withRole`, their role: "Cara Shah (Committee Member)".
 */
export function actorLabel(name: string, role: string, withRole = true) {
  if (role === UserRole.SuperAdmin) return USER_ROLE_LABELS[UserRole.SuperAdmin]
  return withRole ? `${name} (${USER_ROLE_LABELS[role as UserRole] ?? role})` : name
}

/** "A-101", or just the house number for societies without named blocks. */
export const formatHouse = (block?: string | null, houseNumber?: string | null) =>
  [block, houseNumber].filter(Boolean).join("-")
