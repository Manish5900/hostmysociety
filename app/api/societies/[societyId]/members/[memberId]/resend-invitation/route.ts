import { ApiError, json, route } from "@/lib/api"
import { assertSocietyAccess, requireActor } from "@/lib/auth/actor"
import { findSociety } from "@/lib/society"
import { assertCanManageMembers, resendMemberInvitation } from "@/lib/society-member"

type Context = RouteContext<"/api/societies/[societyId]/members/[memberId]/resend-invitation">

/**
 * Emails a new password to a member who hasn't signed in yet.
 * Responds with `{ message }`; a failed email is a 502.
 */
export const POST = route(async (request, ctx: Context) => {
  const { societyId, memberId } = await ctx.params
  const actor = await requireActor(request)
  assertSocietyAccess(actor, societyId)
  assertCanManageMembers(actor)

  const society = await findSociety(societyId)
  const { member, emailSent } = await resendMemberInvitation(actor, society, memberId)
  if (!emailSent) throw new ApiError(502, `Couldn't send the invitation to ${member.email}. Please try again.`)
  return json({ message: `Invitation sent to ${member.email}` })
})
