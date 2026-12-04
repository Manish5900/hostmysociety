import { z } from "zod"
import { ApiError, json, paginated, parseBody, route } from "@/lib/api"
import { requireActor } from "@/lib/auth/actor"
import { listComplaints, raiseComplaint } from "@/lib/complaints"
import { listComplaintsQuerySchema, raiseComplaintSchema } from "@/lib/validations/complaint"

/**
 * Complaints the caller may see: super admin (all, or `societyId`), admins and committee members (their society),
 * everyone else (their own). Query: `status`, `category`, `societyId`, `page`, `limit`.
 */
export const GET = route(async (request) => {
  const actor = await requireActor(request)
  const parsed = listComplaintsQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) throw new ApiError(400, "Invalid query", z.flattenError(parsed.error).fieldErrors)
  const { data, ...meta } = await listComplaints(actor, parsed.data)
  return paginated(data, meta)
})

/** Raises a complaint in the caller's society: `{ category, title, description?, priority?, house? }`. */
export const POST = route(async (request) => {
  const actor = await requireActor(request)
  const values = await parseBody(request, raiseComplaintSchema)
  await raiseComplaint(actor, values)
  return json({ message: "Complaint raised. Your society admin and committee will look into it." }, { status: 201 })
})
