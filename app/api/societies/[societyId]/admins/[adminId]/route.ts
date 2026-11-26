import { json, parseBody, route } from "@/lib/api"
import { assertSuperAdmin, requireActor } from "@/lib/auth/actor"
import { findSociety } from "@/lib/society"
import { updateSocietyAdmin } from "@/lib/society-admin"
import { societyAdminSchema } from "@/lib/validations/admin"
import { toPublicUser } from "@/models/user"

type Context = RouteContext<"/api/societies/[societyId]/admins/[adminId]">

/**
 * Updates an admin's name and email (`{ firstName, lastName, email }`). Super admin only.
 * If an admin who hasn't signed in yet gets a new email, the invitation is resent to it.
 * Responds with `{ message, emailSent, data: admin }` (`emailSent` is null when no email was needed).
 */
export const PATCH = route(async (request, ctx: Context) => {
  assertSuperAdmin(await requireActor(request))
  const { societyId, adminId } = await ctx.params
  const values = await parseBody(request, societyAdminSchema)
  const society = await findSociety(societyId)
  const { admin, emailSent } = await updateSocietyAdmin(society, adminId, values)
  const message =
    emailSent === null
      ? `${admin.fullName} updated.`
      : emailSent
        ? `${admin.fullName} updated. Sign-in details sent to the new email ${admin.email}.`
        : `${admin.fullName} updated, but the invitation to ${admin.email} couldn't be sent. Use Resend invitation.`
  return json({ message, emailSent, data: toPublicUser(admin) })
})
