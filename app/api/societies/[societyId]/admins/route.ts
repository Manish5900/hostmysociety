import { json, parseBody, route } from "@/lib/api"
import { assertSocietyAccess, assertSuperAdmin, requireActor } from "@/lib/auth/actor"
import { findSociety, findSocietyAdmins } from "@/lib/society"
import { onboardSocietyAdmin } from "@/lib/society-admin"
import { societyAdminSchema } from "@/lib/validations/admin"
import { toPublicUser } from "@/models/user"

type Context = RouteContext<"/api/societies/[societyId]/admins">

/** Lists the society's admins with their status. Super admin or a member of the society. */
export const GET = route(async (request, ctx: Context) => {
  const { societyId } = await ctx.params
  assertSocietyAccess(await requireActor(request), societyId)
  await findSociety(societyId)
  return json({ data: await findSocietyAdmins(societyId) })
})

/**
 * Adds an admin to the society and emails them their sign-in details. Super admin only.
 * Responds with `{ message, emailSent, data: admin }`.
 */
export const POST = route(async (request, ctx: Context) => {
  assertSuperAdmin(await requireActor(request))
  const { societyId } = await ctx.params
  const values = await parseBody(request, societyAdminSchema)
  const society = await findSociety(societyId)
  const { admin, emailSent } = await onboardSocietyAdmin(society, values)
  const message = emailSent
    ? `${admin.fullName} added. Sign-in details sent to ${admin.email}.`
    : `${admin.fullName} added, but the invitation email couldn't be sent. Use Resend invitation.`
  return json({ message, emailSent, data: toPublicUser(admin) }, { status: 201 })
})
