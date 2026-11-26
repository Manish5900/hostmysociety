import { ApiError } from "@/lib/api"
import { toStateCode } from "@/lib/constants/app"
import { ADMIN_STATUS, type AdminStatus } from "@/lib/constants/config"
import { UserRole } from "@/lib/constants/roles"
import type { SocietyType } from "@/lib/constants/society"
import { connectDB } from "@/lib/db"
import type { SocietyFormInput } from "@/lib/validations/admin"
import { Society } from "@/models/society"
import { User, toPublicUser } from "@/models/user"

export const isObjectId = (value: string) => /^[a-f\d]{24}$/i.test(value)

/** Loads a society by id, or null if the id is malformed or unknown. */
export async function getSociety(societyId: string) {
  if (!isObjectId(societyId)) return null
  await connectDB()
  return Society.findById(societyId)
}

/** Loads a society by id or throws a 404 ApiError (for route handlers). */
export async function findSociety(societyId: string) {
  const society = await getSociety(societyId)
  if (!society) throw new ApiError(404, "Society not found")
  return society
}

/**
 * The society's admins, each with a status: Inactive if the account is deactivated,
 * Active once they have signed in, Email failed if the invitation couldn't be sent, otherwise Pending.
 */
export async function findSocietyAdmins(societyId: string) {
  await connectDB()
  const admins = await User.find({ society: societyId, role: UserRole.Admin }).sort({ createdAt: 1 })
  return admins.map((admin) => ({
    ...toPublicUser(admin),
    status: (!admin.isActive
      ? ADMIN_STATUS.INACTIVE
      : admin.lastLoginAt
        ? ADMIN_STATUS.ACTIVE
        : admin.inviteEmailFailed
          ? ADMIN_STATUS.EMAIL_FAILED
          : ADMIN_STATUS.PENDING) as AdminStatus,
  }))
}

export type SocietyAdmin = Awaited<ReturnType<typeof findSocietyAdmins>>[number]

type SocietyDocument = NonNullable<Awaited<ReturnType<typeof getSociety>>>

/** Plain values for the edit form (safe to pass to a Client Component). */
export function toSocietyFormValues(society: SocietyDocument): SocietyFormInput {
  const address = society.address
  return {
    name: society.name,
    regNumber: society.regNumber ?? "",
    type: society.type as SocietyType,
    address: {
      line1: address?.line1 ?? "",
      line2: address?.line2 ?? "",
      city: address?.city ?? "",
      state: toStateCode(address?.state ?? ""),
      pincode: address?.pincode ?? "",
    },
    contact: { email: society.contact?.email ?? "", phone: society.contact?.phone ?? "" },
    blocks: society.blocks.map((block) => ({
      name: block.name ?? "",
      // Keep a starter floor so switching a row-house society to apartment has a row to fill in.
      floors: block.floors.length
        ? block.floors.map(({ floorNumber, totalHouses }) => ({ floorNumber, totalHouses }))
        : [{ floorNumber: 0, totalHouses: 0 }],
      totalHouses: block.totalBlockHouses,
    })),
    admins: [],
  }
}
