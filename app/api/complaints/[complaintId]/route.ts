import { json, parseBody, route } from "@/lib/api"
import { requireActor } from "@/lib/auth/actor"
import { COMPLAINT_STATUS_LABELS, type ComplaintStatus } from "@/lib/constants/complaints"
import { updateComplaint } from "@/lib/complaints"
import { updateComplaintSchema } from "@/lib/validations/complaint"

type Context = RouteContext<"/api/complaints/[complaintId]">

/**
 * `{ action: "status", status, note? }` (super admin / admin / committee), or the raiser's
 * `{ action: "withdraw" | "reopen", note? }`. Every change is logged.
 */
export const PATCH = route(async (request, ctx: Context) => {
  const actor = await requireActor(request)
  const { complaintId } = await ctx.params
  const values = await parseBody(request, updateComplaintSchema)
  const complaint = await updateComplaint(actor, complaintId, values)
  const message =
    values.action === "withdraw"
      ? "Complaint withdrawn."
      : values.action === "reopen"
        ? "Complaint reopened."
        : `Complaint marked ${COMPLAINT_STATUS_LABELS[complaint.status as ComplaintStatus].toLowerCase()}.`
  return json({ message })
})
