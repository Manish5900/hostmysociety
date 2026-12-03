import { ApiError, json, parseBody, route } from "@/lib/api"
import { getCurrentUser } from "@/lib/auth/session"
import { getMyHouses, submitHouseRequest } from "@/lib/requests"
import { houseDetailsSchema } from "@/lib/validations/request"

async function requireUser() {
  const user = await getCurrentUser()
  if (!user) throw new ApiError(401, "Not authenticated")
  return user
}

/** The signed-in user's verified houses (owners: with occupancy), open/rejected house requests and the society's blocks. */
export const GET = route(async () => json({ data: await getMyHouses(await requireUser()) }))

/**
 * Asks for a house to be added to the signed-in user (`{ block, houseNumber }`: House add), or for one of
 * their verified houses to be changed (`{ block, houseNumber, from: { block, houseNumber } }`: House change).
 * Applied once approved.
 */
export const POST = route(async (request) => {
  const user = await requireUser()
  const values = await parseBody(request, houseDetailsSchema)
  const { item: data, applied } = await submitHouseRequest(user, values)
  const message = applied
    ? "House details updated."
    : "Request sent. The house shows as verified once it's approved."
  return json({ message, applied, data }, { status: applied ? 200 : 201 })
})
