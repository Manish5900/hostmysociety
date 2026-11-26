import { ApiError, json, route } from "@/lib/api"
import { assertSuperAdmin, requireActor } from "@/lib/auth/actor"
import { findSociety } from "@/lib/society"
import { resendAdminInvitation } from "@/lib/society-admin"

type Context = RouteContext<"/api/societies/[societyId]/admins/[adminId]/resend-invitation">

/**
 * Emails a new password to an admin who hasn't signed in yet. Super admin only.
 * Responds with `{ message }`; a failed email is a 502.
 */
export const POST = route(async (request, ctx: Context) => {
  assertSuperAdmin(await requireActor(request))
  const { societyId, adminId } = await ctx.params
  const society = await findSociety(societyId)
  const { admin, emailSent } = await resendAdminInvitation(society, adminId)
  if (!emailSent) throw new ApiError(502, `Couldn't send the invitation to ${admin.email}. Please try again.`)
  return json({ message: `Invitation sent to ${admin.email}` })
})
