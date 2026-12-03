import { ApiError, json, parseBody, route } from "@/lib/api"
import { findSocietyByJoinCode } from "@/lib/join-link"
import { createSelfJoinRequest } from "@/lib/requests"
import { joinSocietySchema } from "@/lib/validations/join"

type Context = RouteContext<"/api/join/[code]">

/**
 * Public: a resident registers as owner or tenant through the society's join link / QR code.
 * Creates a pending Add owner / Add tenant request; the account is created and emailed once approved.
 */
export const POST = route(async (request, ctx: Context) => {
  const { code } = await ctx.params
  const society = await findSocietyByJoinCode(code)
  if (!society) throw new ApiError(404, "This join link is invalid or no longer active")
  const values = await parseBody(request, joinSocietySchema)
  await createSelfJoinRequest(society, values)
  return json(
    {
      message: `Thanks ${values.firstName}! Your details were sent to ${society.name} for approval. You'll get an email with your sign-in details once approved.`,
    },
    { status: 201 }
  )
})
