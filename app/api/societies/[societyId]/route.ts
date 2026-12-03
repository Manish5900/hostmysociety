import { ApiError, json, parseBody, route } from "@/lib/api"
import { assertSocietyAccess, requireActor } from "@/lib/auth/actor"
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { findSociety, findSocietyAdmins } from "@/lib/society"
import { calculateHouseTotals } from "@/lib/society-houses"
import { updateSocietySchema } from "@/lib/validations/society"
import { Society } from "@/models/society"
import { User } from "@/models/user"

/** Throws if a named block that's being removed (or renamed) still has members' houses in it. */
async function assertBlocksStillUsedKept(
  societyId: string,
  before: readonly { name?: string | null }[],
  after: readonly { name?: string | null }[]
) {
  const kept = new Set(after.map((block) => block.name?.trim().toUpperCase()).filter(Boolean))
  const removed = before.map((block) => block.name?.trim()).filter((name): name is string => !!name && !kept.has(name.toUpperCase()))
  if (!removed.length) return
  await connectDB()
  for (const name of removed) {
    const count = await User.countDocuments({ society: societyId, isActive: true, "houses.block": name })
    if (count) {
      throw new ApiError(
        409,
        `Block ${name} can't be removed or renamed: ${count} ${count === 1 ? "member has" : "members have"} a house in it. Move or remove them first.`,
        { blocks: [`Block ${name} is still in use`] }
      )
    }
  }
}

type Context = RouteContext<"/api/societies/[societyId]">

/** Returns the society with its admins. Super admin or a member of the society. */
export const GET = route(async (request, ctx: Context) => {
  const { societyId } = await ctx.params
  assertSocietyAccess(await requireActor(request), societyId)
  const society = await findSociety(societyId)
  return json({ society, admins: await findSocietyAdmins(societyId) })
})

/**
 * Updates a society: the super admin (any society) or an admin of the society (their own; name, type, city, state
 * and pincode stay as they are).
 * Takes the full editable payload (same shape as onboarding, minus admins; status is changed via /status);
 * optional fields left out are cleared. House totals are recalculated from the blocks.
 * A named block can't be removed or renamed while members still have houses in it.
 */
export const PATCH = route(async (request, ctx: Context) => {
  const actor = await requireActor(request)
  const { societyId } = await ctx.params
  assertSocietyAccess(actor, societyId)
  const isSuperAdmin = actor.kind === "super-admin"
  if (!isSuperAdmin && actor.user.role !== UserRole.Admin) {
    throw new ApiError(403, "Only the super admin or the society's admins can change it")
  }
  const data = await parseBody(request, updateSocietySchema)
  const society = await findSociety(societyId)
  // Only the super admin changes the name, type and location (city, state, pincode); admins keep the current ones.
  const name = isSuperAdmin ? data.name : society.name
  const type = isSuperAdmin ? data.type : (society.type as typeof data.type)
  const address = isSuperAdmin
    ? data.address
    : {
        ...data.address,
        city: society.address?.city ?? data.address.city,
        state: society.address?.state ?? data.address.state,
        pincode: society.address?.pincode ?? data.address.pincode,
      }

  if (
    data.regNumber &&
    (await Society.exists({ regNumber: data.regNumber, _id: { $ne: society._id } }))
  ) {
    throw new ApiError(409, "A society with this registration number already exists", {
      regNumber: ["Already registered"],
    })
  }

  const { blocks, totalSocietyHouses } = calculateHouseTotals(type, data.blocks)
  await assertBlocksStillUsedKept(societyId, society.blocks, blocks)
  // Setting undefined unsets the field, so cleared optional values are removed.
  society.set({
    name,
    regNumber: data.regNumber,
    type,
    address,
    contact: data.contact,
    blocks,
    totalSocietyHouses,
  })
  await society.save()

  return json({ society })
})
