import { randomBytes } from "node:crypto"
import { ApiError } from "@/lib/api"
import { hashPassword } from "@/lib/auth/password"
import { UserRole } from "@/lib/constants/roles"
import { DEFAULT_NO_OF_ADMIN_ALLOWED } from "@/lib/constants/society"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { sendSocietyAdminInviteEmail, sendSocietyCredentialsEmail } from "@/lib/mail"
import type { SocietyAdminValues } from "@/lib/validations/admin"
import { Society } from "@/models/society"
import { User, type UserDocument } from "@/models/user"

type SocietyRef = { _id: unknown; name: string }

/** Who the sign-in details go to: a named admin, or the society's own contact email. */
export type AdminRecipient = "admin" | "society"

/** A freshly created admin account and the password that still has to be emailed. */
export type PendingAdmin = { admin: UserDocument; tempPassword: string; recipient: AdminRecipient }

// Random part plus fixed suffix so it always satisfies the password rules.
export const generateTempPassword = () => `${randomBytes(9).toString("base64url")}Aa1`

/**
 * Throws if the email belongs to someone who can't become this society's admin.
 * `field` is the key the error is reported under (e.g. `admins.1.email`).
 */
export async function assertCanBeSocietyAdmin(email: string, societyId?: string, field = "email") {
  const existing = await User.findOne({ email: email.toLowerCase() })
  if (!existing) return null
  if (existing.role === UserRole.SuperAdmin || !societyId || existing.society?.toString() !== societyId) {
    throw new ApiError(409, `An account with ${email} already exists`, { [field]: ["Already registered"] })
  }
  return existing
}

/** Creates a new admin account with its own random password. Does not send any email. */
export async function createSocietyAdmin(
  society: SocietyRef,
  { firstName, lastName, email }: SocietyAdminValues,
  recipient: AdminRecipient = "admin",
  field = "email"
): Promise<PendingAdmin> {
  const tempPassword = generateTempPassword()
  try {
    const admin = await User.create({
      firstName,
      lastName,
      email: email.toLowerCase(),
      passwordHash: await hashPassword(tempPassword),
      role: UserRole.Admin,
      society: String(society._id),
    })
    return { admin, tempPassword, recipient }
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new ApiError(409, `An account with ${email} already exists`, { [field]: ["Already registered"] })
    }
    throw error
  }
}

/**
 * Emails each pending admin its own sign-in details.
 * Never throws for a failed email: returns the addresses that could not be reached.
 */
export async function sendAdminCredentials(society: SocietyRef, pending: PendingAdmin[]): Promise<string[]> {
  const results = await Promise.allSettled(
    pending.map(({ admin, tempPassword, recipient }) =>
      recipient === "society"
        ? sendSocietyCredentialsEmail(admin.email, society.name, tempPassword)
        : sendSocietyAdminInviteEmail(admin.email, admin.firstName, society.name, tempPassword)
    )
  )
  // Remember the outcome on each admin, so a failed email shows on that admin's row.
  await Promise.all(
    pending.map(({ admin }, index) =>
      User.updateOne({ _id: admin._id }, { inviteEmailFailed: results[index].status === "rejected" })
    )
  )
  const failed = results.flatMap((result, index) => (result.status === "rejected" ? [pending[index].admin.email] : []))
  if (failed.length) console.error("[mail] Could not send admin credentials to", failed, results)
  return failed
}

/** Marks the admin's society Active the first time one of its admins signs in (an Inactive society stays Inactive). */
export async function activateSocietyOnAdminSignIn(user: { role: string; society?: unknown }) {
  if (user.role !== UserRole.Admin || !user.society) return
  await Society.updateOne({ _id: user.society, status: SOCIETY_STATUS.INVITED }, { status: SOCIETY_STATUS.ACTIVE })
}

/** Active admin accounts of the society (deactivated admins don't take a slot). */
export const countSocietyAdmins = (societyId: string) =>
  User.countDocuments({ society: societyId, role: UserRole.Admin, isActive: true })

/** How many more admins the society may get, from its `adminAllowed`. */
export async function adminSlotsLeft(society: { _id: unknown; adminAllowed?: number | null }) {
  const allowed = society.adminAllowed ?? DEFAULT_NO_OF_ADMIN_ALLOWED
  return Math.max(0, allowed - (await countSocietyAdmins(String(society._id))))
}

/** Throws when the society already has as many admins as its `adminAllowed`. */
export async function assertAdminSlot(society: { _id: unknown; adminAllowed?: number | null }) {
  if ((await adminSlotsLeft(society)) > 0) return
  const allowed = society.adminAllowed ?? DEFAULT_NO_OF_ADMIN_ALLOWED
  throw new ApiError(409, `This society already has ${allowed} admin${allowed === 1 ? "" : "s"}, the most allowed.`, {
    role: ["Admin limit reached"],
  })
}

/**
 * Onboards an admin for an existing society.
 * A member of the same society is promoted; otherwise a new account is created
 * with a password that is emailed to them. A failed email keeps the account
 * and marks the society's invitation as failed.
 */
export async function onboardSocietyAdmin(
  society: SocietyWithContact,
  values: SocietyAdminValues
): Promise<{ admin: UserDocument; emailSent: boolean }> {
  const existing = await assertCanBeSocietyAdmin(values.email, String(society._id))
  if (existing?.role !== UserRole.Admin) await assertAdminSlot(society)
  if (existing) {
    existing.role = UserRole.Admin
    return { admin: await existing.save(), emailSent: true }
  }

  if ("status" in society && society.status === SOCIETY_STATUS.INACTIVE) {
    throw new ApiError(409, "This society is inactive. Activate it before adding admins.")
  }
  const pending = await createSocietyAdmin(society, values)
  const failed = await sendAdminCredentials(society, [pending])
  return { admin: pending.admin, emailSent: failed.length === 0 }
}

/** Gives an admin a new password (old ones stop working). The caller emails it. */
async function resetAdminPassword(admin: UserDocument, contactEmail?: string | null): Promise<PendingAdmin> {
  const tempPassword = generateTempPassword()
  admin.passwordHash = await hashPassword(tempPassword)
  admin.tokenVersion = (admin.tokenVersion ?? 0) + 1
  await admin.save()
  return { admin, tempPassword, recipient: admin.email === contactEmail?.toLowerCase() ? "society" : "admin" }
}

/** Loads one admin of the society or throws 404. */
export async function findSocietyAdmin(societyId: string, adminId: string) {
  const admin = /^[a-f\d]{24}$/i.test(adminId)
    ? await User.findOne({ _id: adminId, society: societyId, role: UserRole.Admin })
    : null
  if (!admin) throw new ApiError(404, "Admin not found")
  return admin
}

type SocietyWithContact = SocietyRef & {
  status?: string | null
  adminAllowed?: number | null
  contact?: { email?: string | null } | null
}

/** Emails one admin a fresh password. Returns whether it was sent. */
async function inviteAdmin(society: SocietyWithContact, admin: UserDocument) {
  const failed = await sendAdminCredentials(society, [await resetAdminPassword(admin, society.contact?.email)])
  return failed.length === 0
}

/** Resends the invitation to one admin who hasn't signed in yet. */
export async function resendAdminInvitation(society: SocietyWithContact, adminId: string) {
  if (society.status === SOCIETY_STATUS.INACTIVE) {
    throw new ApiError(409, "This society is inactive. Activate it before resending the invitation.")
  }
  const admin = await findSocietyAdmin(String(society._id), adminId)
  if (admin.lastLoginAt) throw new ApiError(409, `${admin.fullName} has already signed in`)
  if (!admin.isActive) throw new ApiError(409, `${admin.fullName}'s account is deactivated`)
  return { admin, emailSent: await inviteAdmin(society, admin) }
}

/**
 * Updates an admin's name and email.
 * If an admin who hasn't signed in yet gets a new email, the invitation is sent again to the new address.
 */
export async function updateSocietyAdmin(society: SocietyWithContact, adminId: string, values: SocietyAdminValues) {
  const societyId = String(society._id)
  const admin = await findSocietyAdmin(societyId, adminId)
  const email = values.email.toLowerCase()
  const emailChanged = email !== admin.email

  if (emailChanged && (await User.exists({ email, _id: { $ne: admin._id } }))) {
    throw new ApiError(409, `An account with ${values.email} already exists`, { email: ["Already registered"] })
  }
  admin.set({ firstName: values.firstName, lastName: values.lastName, email })
  await admin.save()

  const reinvite = emailChanged && !admin.lastLoginAt && admin.isActive
  const emailSent = reinvite ? await inviteAdmin(society, admin) : null
  return { admin, emailSent }
}
