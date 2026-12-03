import { z } from "zod"
import { ApiError, json, paginated, parseBody, route } from "@/lib/api"
import { assertSocietyAccess, requireActor } from "@/lib/auth/actor"
import { REQUEST_TYPE, REQUEST_TYPE_LABELS } from "@/lib/constants/requests"
import { connectDB } from "@/lib/db"
import { listRequests, raiseRequest } from "@/lib/requests"
import { findSociety, isObjectId } from "@/lib/society"
import { listRequestsQuerySchema, raiseRequestSchema } from "@/lib/validations/request"
import { User } from "@/models/user"

/**
 * Requests the caller may see: super admin (all, or `societyId`), admin and committee members (own society),
 * everyone else (the ones they raised).
 * Query: `status`, `type`, `societyId`, `page`, `limit`.
 */
export const GET = route(async (request) => {
  const actor = await requireActor(request)
  const parsed = listRequestsQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) throw new ApiError(400, "Invalid query", z.flattenError(parsed.error).fieldErrors)
  const { data, ...meta } = await listRequests(actor, parsed.data)
  return paginated(data, meta)
})

/**
 * Raises a request: `{ type: "remove_owner" | "remove_tenant", memberId, house?, note? }`,
 * `{ type: "change_owner" | "change_tenant", memberId, house?, person: { firstName, lastName, email }, note? }`
 * or `{ type: "occupancy_change", occupancy, memberId?, house?, tenant?, note? }` (owners leave out `memberId` for their
 * own houses; `tenant: { firstName, lastName, email }` is required for "rented" and invited on approval).
 * `house` (`{ block, houseNumber }`) picks which of the member's houses; it may be left out when they have only one.
 * Which types a role may raise: REQUEST_TYPES_BY_ROLE.
 * Super admin and admin requests are applied straight away (`applied: true`).
 */
export const POST = route(async (request) => {
  const actor = await requireActor(request)
  const values = await parseBody(request, raiseRequestSchema)

  // The society is the member's (remove/change) or the caller's own (occupancy).
  let societyId: string | undefined
  if ("memberId" in values && values.memberId) {
    await connectDB()
    const member = isObjectId(values.memberId) ? await User.findById(values.memberId).select("society") : null
    societyId = member?.society?.toString()
    if (!societyId) throw new ApiError(404, "Member not found")
  } else {
    societyId = actor.user?.society?.toString()
    if (!societyId) throw new ApiError(409, "You aren't linked to a society")
  }
  assertSocietyAccess(actor, societyId)
  const society = await findSociety(societyId)

  const { applied, emailSent } = await raiseRequest(actor, society, values)
  const label = REQUEST_TYPE_LABELS[values.type]
  const message = !applied
    ? `${label} request sent for approval.`
    : values.type === REQUEST_TYPE.OCCUPANCY_CHANGE
      ? !values.tenant || values.occupancy !== "rented"
        ? "Occupancy updated."
        : emailSent === false
          ? "Occupancy updated and tenant added, but the invitation email couldn't be sent. Use Resend invitation."
          : emailSent === undefined
            ? "Occupancy updated. The house was added to the tenant's existing account."
            : `Occupancy updated. ${values.tenant.firstName} has been emailed their sign-in details.`
      : values.type === REQUEST_TYPE.REMOVE_OWNER || values.type === REQUEST_TYPE.REMOVE_TENANT
        ? "Member removed from the house."
        : emailSent === false
          ? "Member changed, but the invitation email couldn't be sent. Use Resend invitation."
          : emailSent === undefined
            ? "Member changed. The house was added to the new member's existing account."
            : "Member changed. The new member has been emailed their sign-in details."
  return json({ message, applied }, { status: applied ? 200 : 202 })
})
