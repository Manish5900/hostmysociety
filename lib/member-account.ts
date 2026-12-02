import type { Types } from "mongoose"
import { ApiError } from "@/lib/api"
import { hashPassword } from "@/lib/auth/password"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { USER_ROLE_LABELS, type UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { sendMemberInviteEmail } from "@/lib/mail"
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
  block?: string | null
  houseNumber?: string | null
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

/** Emails the member their sign-in details and remembers whether it worked. */
export async function sendMemberInvite(society: SocietyRef, member: UserDocument, tempPassword: string) {
  let emailSent = true
  try {
    await sendMemberInviteEmail(
      member.email,
      member.firstName,
      society.name,
      USER_ROLE_LABELS[member.role as UserRole],
      tempPassword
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
      block: values.block || undefined,
      houseNumber: values.houseNumber || undefined,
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

/** Deactivates a member (signs them out everywhere) and clears their house. */
export async function deactivateMember(member: UserDocument) {
  member.set({
    isActive: false,
    block: undefined,
    houseNumber: undefined,
    occupancy: undefined,
    tokenVersion: (member.tokenVersion ?? 0) + 1,
  })
  await member.save()
}
