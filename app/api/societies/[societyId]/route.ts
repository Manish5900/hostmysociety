import { ApiError, json, parseBody, route } from "@/lib/api"
import { assertSocietyAccess, assertSuperAdmin, requireActor } from "@/lib/auth/actor"
import { findSociety, findSocietyAdmins } from "@/lib/society"
import { calculateHouseTotals } from "@/lib/society-houses"
import { updateSocietySchema } from "@/lib/validations/society"
import { Society } from "@/models/society"

type Context = RouteContext<"/api/societies/[societyId]">

/** Returns the society with its admins. Super admin or a member of the society. */
export const GET = route(async (request, ctx: Context) => {
  const { societyId } = await ctx.params
  assertSocietyAccess(await requireActor(request), societyId)
  const society = await findSociety(societyId)
  return json({ society, admins: await findSocietyAdmins(societyId) })
})

/**
 * Updates a society. Super admin only.
 * Takes the full editable payload (same shape as onboarding, minus admins; status is changed via /status);
 * optional fields left out are cleared. House totals are recalculated from the blocks.
 */
export const PATCH = route(async (request, ctx: Context) => {
  assertSuperAdmin(await requireActor(request))
  const { societyId } = await ctx.params
  const data = await parseBody(request, updateSocietySchema)
  const society = await findSociety(societyId)

  if (
    data.regNumber &&
    (await Society.exists({ regNumber: data.regNumber, _id: { $ne: society._id } }))
  ) {
    throw new ApiError(409, "A society with this registration number already exists", {
      regNumber: ["Already registered"],
    })
  }

  const { blocks, totalSocietyHouses } = calculateHouseTotals(data.type, data.blocks)
  // Setting undefined unsets the field, so cleared optional values are removed.
  society.set({
    name: data.name,
    regNumber: data.regNumber,
    type: data.type,
    address: data.address,
    contact: data.contact,
    blocks,
    totalSocietyHouses,
  })
  await society.save()

  return json({ society })
})
