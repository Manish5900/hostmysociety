import { ApiError, json, parseBody, route } from "@/lib/api"
import { getCurrentUser } from "@/lib/auth/session"
import { getMyHouse, submitHouseRequest } from "@/lib/requests"
import { houseDetailsSchema } from "@/lib/validations/request"

async function requireUser() {
  const user = await getCurrentUser()
  if (!user) throw new ApiError(401, "Not authenticated")
  return user
}

/** The signed-in user's verified house, latest open/rejected request, occupancy (owners) and the society's blocks. */
export const GET = route(async () => json({ data: await getMyHouse(await requireUser()) }))

/**
 * Asks for the signed-in user's block and house number to be set (`{ block, houseNumber }`):
 * a House add or House change request. Updates the open one if there is one. Applied once approved.
 */
export const POST = route(async (request) => {
  const user = await requireUser()
  const values = await parseBody(request, houseDetailsSchema)
  const { item: data, applied } = await submitHouseRequest(user, values)
  const message = applied
    ? "House details updated."
    : "Request sent. Your house shows as verified once it's approved."
  return json({ message, applied, data }, { status: applied ? 200 : 201 })
})
