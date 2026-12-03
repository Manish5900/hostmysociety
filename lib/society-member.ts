import type { QueryFilter } from "mongoose"
import { ApiError } from "@/lib/api"
import { actorRole, type Actor } from "@/lib/auth/actor"
import { hashPassword } from "@/lib/auth/password"
import { accountStatus } from "@/lib/constants/config"
import { canHaveHouses, getInvitableRoles, MEMBER_ROLES, USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { assertSocietyActive, sendMemberInvite, type SocietyRef } from "@/lib/member-account"
import { createAddRequest } from "@/lib/requests"
import { isObjectId } from "@/lib/society"
import { generateTempPassword, resendAdminInvitation } from "@/lib/society-admin"
import type { InviteMemberValues, ListMembersQuery } from "@/lib/validations/member"
import { anyHouseFilter, findHouse } from "@/lib/houses"
import { User, toPublicUser, type UserDoc, type UserDocument } from "@/models/user"

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Throws unless the caller may manage members at all (see INVITABLE_ROLES). */
export function assertCanManageMembers(actor: Actor) {
  if (getInvitableRoles(actorRole(actor)).length === 0) throw new ApiError(403, "You can't manage members")
}

/**
 * Members the caller may see in the society.
 * Owners only see the tenants of their own houses (or ones they invited); everyone else sees all members.
 */
function visibleMembersFilter(actor: Actor, societyId: string): QueryFilter<UserDoc> {
  const base = { society: societyId, role: { $in: MEMBER_ROLES } }
  if (actorRole(actor) !== UserRole.Owner || actor.kind !== "user") return base
  const owner = actor.user
  const ownHouses = owner.houses.length ? [anyHouseFilter(owner.houses.map((house) => ({ block: house.block, houseNumber: house.houseNumber })))] : []
  return { ...base, role: UserRole.Tenant, $or: [{ invitedBy: owner._id }, ...ownHouses] }
}

export function toMember(user: UserDocument) {
  return {
    ...toPublicUser(user),
    status: accountStatus(user),
    createdAt: (user.get("createdAt") as Date).toISOString(),
  }
}

export type Member = ReturnType<typeof toMember>

/** Paginated members of the society the caller may see, newest first. */
export async function listMembers(actor: Actor, societyId: string, { q, role, page, limit }: ListMembersQuery) {
  const filter: QueryFilter<UserDoc> = { $and: [visibleMembersFilter(actor, societyId)] }
  if (role) filter.$and!.push({ role })
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i")
    filter.$and!.push({
      $or: ["firstName", "lastName", "email", "houses.block", "houses.houseNumber"].map((field) => ({ [field]: pattern })),
    })
  }

  await connectDB()
  const [members, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ])
  return { data: members.map(toMember), page, limit, total }
}

/**
 * Adds a member. The caller may only invite the roles allowed for their own role.
 * Super admin and admin invites create the account and email it straight away (logged as an approved request);
 * committee member and owner invites become an "Add …" request that creates the account once approved.
 * An owner's tenant always gets one of the owner's houses (their only one when they leave it out).
 */
export async function inviteMember(actor: Actor, society: SocietyRef, values: InviteMemberValues) {
  const role = actorRole(actor)
  if (!getInvitableRoles(role).includes(values.role)) {
    throw new ApiError(403, `You can't invite members as ${USER_ROLE_LABELS[values.role]}`, { role: ["Not allowed"] })
  }
  assertSocietyActive(society)

  let { block, houseNumber, moreHouses } = values
  if (role === UserRole.Owner && actor.kind === "user") {
    const houses = actor.user.houses
    if (!houses.length) throw new ApiError(409, "Your house needs to be verified before you can add a tenant.")
    const house = houseNumber ? findHouse(houses, { block, houseNumber }) : houses.length === 1 ? houses[0] : undefined
    if (!house) {
      throw new ApiError(400, "Validation failed", { houseNumber: [houseNumber ? "Not one of your houses" : "Select a house"] })
    }
    block = house.block ?? ""
    houseNumber = house.houseNumber
    // Every extra house must be the owner's too.
    moreHouses = moreHouses.map((extra, index) => {
      const own = findHouse(houses, extra)
      if (!own) throw new ApiError(400, "Validation failed", { [`moreHouses.${index}.houseNumber`]: ["Not one of your houses"] })
      return { block: own.block ?? "", houseNumber: own.houseNumber }
    })
  }
  // Security and others have no house; owners, tenants, committee members and admins may have several.
  if (!canHaveHouses(values.role)) {
    moreHouses = []
    block = houseNumber = ""
  }

  // Every add is an "Add …" request: applied straight away for super admin / admin (and logged),
  // waiting for approval for committee members and owners.
  const { request, member, emailSent } = await createAddRequest(actor, society, { ...values, block, houseNumber, moreHouses })
  return { member: member ?? null, emailSent, request: member ? null : request }
}

/** Emails a fresh password to a member who hasn't signed in yet (the old one stops working). */
export async function resendMemberInvitation(actor: Actor, society: SocietyRef, memberId: string) {
  assertSocietyActive(society)
  await connectDB()
  const member = isObjectId(memberId)
    ? await User.findOne({ $and: [visibleMembersFilter(actor, String(society._id)), { _id: memberId }] })
    : null
  if (!member) throw new ApiError(404, "Member not found")
  if (!getInvitableRoles(actorRole(actor)).includes(member.role as UserRole)) {
    throw new ApiError(403, `You can't re-invite members as ${USER_ROLE_LABELS[member.role as UserRole]}`)
  }
  if (member.role === UserRole.Admin) {
    const { admin, emailSent } = await resendAdminInvitation(society, memberId)
    return { member: admin, emailSent }
  }
  if (member.lastLoginAt) throw new ApiError(409, `${member.fullName} has already signed in`)
  if (!member.isActive) throw new ApiError(409, `${member.fullName}'s account is deactivated`)

  const tempPassword = generateTempPassword()
  member.passwordHash = await hashPassword(tempPassword)
  member.tokenVersion = (member.tokenVersion ?? 0) + 1
  await member.save()
  return { member, emailSent: await sendMemberInvite(society, member, tempPassword) }
}
