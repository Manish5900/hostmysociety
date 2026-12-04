import { json, parseBody, route } from "@/lib/api"
import { requireActor } from "@/lib/auth/actor"
import { REQUEST_TYPE_LABELS, type RequestType } from "@/lib/constants/requests"
import { editRequest, reviewRequest } from "@/lib/requests"
import { editRequestSchema, reviewRequestSchema } from "@/lib/validations/request"

type Context = RouteContext<"/api/requests/[requestId]">

/**
 * Approves (applies) or rejects a pending request: `{ action: "approve" | "reject", reason? }`.
 * Super admin, or an admin/committee member of the request's society; never one's own request.
 */
export const PATCH = route(async (request, ctx: Context) => {
  const actor = await requireActor(request)
  const { requestId } = await ctx.params
  const values = await parseBody(request, reviewRequestSchema)
  const { request: reviewed, emailSent } = await reviewRequest(actor, requestId, values)
  const label = REQUEST_TYPE_LABELS[reviewed.type as RequestType]
  const message =
    values.action === "reject"
      ? `${label} request rejected.`
      : emailSent === false
        ? `${label} request approved, but the invitation email couldn't be sent. Use Resend invitation on the Members page.`
        : `${label} request approved.`
  return json({ message })
})

/**
 * Edits a pending request (the requester, or a reviewer of its society). Body: see `editRequestSchema`;
 * the fields used depend on the request type. Logged as "Edited" with what changed.
 */
export const PUT = route(async (request, ctx: Context) => {
  const actor = await requireActor(request)
  const { requestId } = await ctx.params
  const values = await parseBody(request, editRequestSchema)
  const { request: edited } = await editRequest(actor, requestId, values)
  return json({ message: `${REQUEST_TYPE_LABELS[edited.type as RequestType]} request updated.` })
})
