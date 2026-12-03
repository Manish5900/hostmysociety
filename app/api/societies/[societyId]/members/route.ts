import { z } from "zod"
import { ApiError, json, paginated, parseBody, route } from "@/lib/api"
import { formatHouse } from "@/lib/constants/requests"
import { payloadHouses } from "@/lib/houses"
import { assertSocietyAccess, requireActor } from "@/lib/auth/actor"
import { findSociety } from "@/lib/society"
import { assertCanManageMembers, inviteMember, listMembers, toMember } from "@/lib/society-member"
import { inviteMemberSchema, listMembersQuerySchema } from "@/lib/validations/member"

type Context = RouteContext<"/api/societies/[societyId]/members">

/**
 * Lists the society's members (everyone except admins), newest first.
 * Super admin, admin and committee members see all; owners see only their house's tenants.
 * Query: `q` (name, email, block, house number), `role`, `page`, `limit`.
 */
export const GET = route(async (request, ctx: Context) => {
  const { societyId } = await ctx.params
  const actor = await requireActor(request)
  assertSocietyAccess(actor, societyId)
  assertCanManageMembers(actor)

  const parsed = listMembersQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) throw new ApiError(400, "Invalid query", z.flattenError(parsed.error).fieldErrors)

  await findSociety(societyId)
  const { data, ...meta } = await listMembers(actor, societyId, parsed.data)
  return paginated(data, meta)
})

/**
 * Invites a member and emails them their sign-in details (super admin, admin).
 * Committee member and owner invites become a request instead (202 with `{ message, pending: true }`).
 * Allowed roles depend on the caller (owners can only invite tenants to their own house).
 * Responds with `{ message, emailSent, data: member }`.
 */
export const POST = route(async (request, ctx: Context) => {
  const { societyId } = await ctx.params
  const actor = await requireActor(request)
  assertSocietyAccess(actor, societyId)
  assertCanManageMembers(actor)

  const values = await parseBody(request, inviteMemberSchema)
  const society = await findSociety(societyId)
  const { member, emailSent, request: pendingRequest } = await inviteMember(actor, society, values)
  if (!member) {
    return json(
      {
        message: `Request to add ${values.firstName} ${values.lastName} sent for approval. They get the invitation once it's approved.`,
        pending: true,
        data: { requestId: pendingRequest!._id.toString() },
      },
      { status: 202 }
    )
  }
  // No email when the house went to the person's existing owner/tenant account.
  const message =
    emailSent === undefined
      ? `${payloadHouses(values).map((house) => formatHouse(house.block, house.houseNumber)).join(", ")} added to ${member.fullName}'s account.`
      : emailSent
        ? `${member.fullName} invited. Sign-in details sent to ${member.email}.`
        : `${member.fullName} added, but the invitation email couldn't be sent. Use Resend invitation.`
  return json({ message, emailSent, data: toMember(member) }, { status: 201 })
})
