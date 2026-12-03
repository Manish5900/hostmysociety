import type { Types } from "mongoose"
import { ApiError } from "@/lib/api"
import { hashPassword } from "@/lib/auth/password"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { formatHouse, type Occupancy } from "@/lib/constants/requests"
import { isHouseRole, USER_ROLE_LABELS, type UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { sendMemberInviteEmail } from "@/lib/mail"
import { findHouse, sameHouse, type HouseRef } from "@/lib/houses"
import { generateTempPassword } from "@/lib/society-admin"
import { User, type UserDocument } from "@/models/user"

export type SocietyRef = {
  _id: unknown
  name: string
  status?: string | null
  adminAllowed?: number | null
  contact?: { email?: string | null } | null
}

export type NewMember = {
  firstName: string
  lastName: string
  email: string
  role: UserRole
  /** Houses they get (owners: with who lives there). */
  houses?: (HouseRef & { occupancy?: Occupancy | null })[]
  invitedBy?: Types.ObjectId | string | null
}

export function assertSocietyActive(society: SocietyRef) {
  if (society.status === SOCIETY_STATUS.INACTIVE) {
    throw new ApiError(409, "This society is inactive. Members can't be invited or changed.")
  }
}

/** Throws if an account with this email exists. */
export async function assertEmailFree(email: string) {
  await connectDB()
  if (await User.exists({ email: email.toLowerCase() })) {
    throw new ApiError(409, `An account with ${email} already exists`, { email: ["Already registered"] })
  }
}

/** Emails the member their sign-in details (with all their houses, in one email) and remembers whether it worked. */
export async function sendMemberInvite(society: SocietyRef, member: UserDocument, tempPassword: string) {
  let emailSent = true
  try {
    await sendMemberInviteEmail(
      member.email,
      member.firstName,
      society.name,
      USER_ROLE_LABELS[member.role as UserRole],
      tempPassword,
      member.houses.map((house) => formatHouse(house.block, house.houseNumber))
    )
  } catch (error) {
    console.error("[mail] Could not send member invitation to", member.email, error)
    emailSent = false
  }
  await User.updateOne({ _id: member._id }, { inviteEmailFailed: !emailSent })
  return emailSent
}

/**
 * Creates a member account (not admins) with a random password and emails it to them.
 * A failed email keeps the account (status "Email failed"); it can be resent.
 */
export async function createMemberAccount(society: SocietyRef, values: NewMember) {
  await assertEmailFree(values.email)
  const tempPassword = generateTempPassword()
  let member: UserDocument
  try {
    member = await User.create({
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email.toLowerCase(),
      passwordHash: await hashPassword(tempPassword),
      role: values.role,
      society: String(society._id),
      houses: (values.houses ?? []).map((house) => ({
        block: house.block || undefined,
        houseNumber: house.houseNumber,
        occupancy: house.occupancy || undefined,
      })),
      invitedBy: values.invitedBy,
    })
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new ApiError(409, `An account with ${values.email} already exists`, { email: ["Already registered"] })
    }
    throw error
  }
  return { member, emailSent: await sendMemberInvite(society, member, tempPassword) }
}

/** Deactivates a member (signs them out everywhere) and clears their houses. */
export async function deactivateMember(member: UserDocument) {
  member.set({ isActive: false, houses: [], tokenVersion: (member.tokenVersion ?? 0) + 1 })
  await member.save()
}

/**
 * The account a new house can be added to instead of creating one: an active owner/tenant of the same
 * society with the same role. Null when nobody has the email; throws when someone else (another role or
 * society, a deactivated account, staff) has it.
 */
export async function findAccountForHouse(society: SocietyRef, email: string, role: UserRole) {
  await connectDB()
  const existing = await User.findOne({ email: email.toLowerCase() })
  if (!existing) return null
  const reusable =
    isHouseRole(role) && existing.role === role && existing.isActive && String(existing.society) === String(society._id)
  if (reusable) return existing
  const detail =
    isHouseRole(role) && existing.role !== role && String(existing.society) === String(society._id)
      ? ` as ${USER_ROLE_LABELS[existing.role as UserRole]}`
      : ""
  throw new ApiError(409, `An account with ${email} already exists${detail}`, { email: ["Already registered"] })
}

/** Throws if the account already has this house. */
export function assertHouseFree(member: UserDocument, house: HouseRef) {
  if (findHouse(member.houses, house)) {
    throw new ApiError(409, `${member.fullName} already has this house`, { houseNumber: ["Already added"] })
  }
}

/**
 * Throws if any of the houses is already linked to another active member of the society ("01" and "1"
 * count as the same house). Used where a house is set without anyone reviewing it (admins' own houses).
 */
export async function assertHousesUnclaimed(
  societyId: Types.ObjectId | string,
  houses: readonly HouseRef[],
  exceptUserId: Types.ObjectId | string
) {
  await connectDB()
  // Societies are small: compare in code so differently written numbers ("01" / "1") still match.
  const others = await User.find({ society: societyId, isActive: true, _id: { $ne: exceptUserId }, "houses.0": { $exists: true } })
    .select("firstName lastName role houses")
  houses.forEach((house, index) => {
    const holder = others.find((other) => findHouse(other.houses, house))
    if (!holder) return
    const linked = findHouse(holder.houses, house)!
    throw new ApiError(
      409,
      `${formatHouse(house.block, house.houseNumber)} is already linked to ${holder.fullName} (${USER_ROLE_LABELS[holder.role as UserRole]}) as ${formatHouse(linked.block, linked.houseNumber)}`,
      { [index === 0 ? "houseNumber" : `moreHouses.${index - 1}.houseNumber`]: ["Already linked to another member"] }
    )
  })
}

/** Adds verified houses to a member (all or none: throws if they already have any of them). */
export async function addHouses(member: UserDocument, houses: readonly (HouseRef & { occupancy?: Occupancy | null })[]) {
  houses.forEach((house) => assertHouseFree(member, house))
  for (const house of houses) {
    member.houses.push({ block: house.block || undefined, houseNumber: house.houseNumber, occupancy: house.occupancy || undefined })
  }
  // Bought back a house they sold earlier: it's theirs again, not "sold".
  member.set({ soldHouses: member.soldHouses.filter((sold) => !houses.some((house) => sameHouse(sold, house))) })
  await member.save()
}

/**
 * Takes a house away from a member; with no houses left the account is deactivated.
 * With `soldTo` (an owner's Change owner) the house stays on their profile as sold while they keep other houses.
 */
export async function removeHouse(member: UserDocument, house: HouseRef, { soldTo }: { soldTo?: string } = {}) {
  const removed = findHouse(member.houses, house)
  if (!removed) throw new ApiError(409, `${member.fullName} no longer has this house`)
  const rest = member.houses.filter((item) => item !== removed)
  if (!rest.length) return deactivateMember(member)
  member.set({ houses: rest })
  if (soldTo !== undefined) {
    const others = member.soldHouses.filter((sold) => !sameHouse(sold, removed))
    member.set({
      soldHouses: [...others, { block: removed.block || undefined, houseNumber: removed.houseNumber, soldAt: new Date(), soldTo }],
    })
  }
  await member.save()
}

/**
 * Gives a house to a person: added to their existing owner/tenant account in the society, or a new
 * account is created and emailed. `emailSent` is undefined when an existing account was used.
 */
export async function placeMember(society: SocietyRef, values: NewMember) {
  const existing = await findAccountForHouse(society, values.email, values.role)
  if (!existing) return { ...(await createMemberAccount(society, values)), existing: false }
  if (values.houses?.length) await addHouses(existing, values.houses)
  return { member: existing, emailSent: undefined, existing: true }
}

