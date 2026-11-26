import { json, parseBody, route } from "@/lib/api"
import { assertSuperAdmin, requireActor } from "@/lib/auth/actor"
import { findSociety } from "@/lib/society"
import { societyStatusSchema } from "@/lib/validations/society"

type Context = RouteContext<"/api/societies/[societyId]/status">

/**
 * Sets a society's status by hand (`{ status: "active" | "inactive" }`). Super admin only.
 * Invitation statuses can't be set here; they follow from sending invitations.
 */
export const PATCH = route(async (request, ctx: Context) => {
  assertSuperAdmin(await requireActor(request))
  const { societyId } = await ctx.params
  const { status } = await parseBody(request, societyStatusSchema)
  const society = await findSociety(societyId)
  society.status = status
  await society.save()
  return json({ data: society })
})
