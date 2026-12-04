import { z } from "zod"
import { COMPLAINT_CATEGORY, COMPLAINT_PRIORITY, COMPLAINT_STATUS } from "@/lib/constants/complaints"

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id")
const blankToUndefined = z.literal("").transform(() => undefined)

export const raiseComplaintSchema = z.object({
  category: z.enum(Object.values(COMPLAINT_CATEGORY), { error: "Pick a topic" }),
  title: z.string().trim().min(3, "Add a short title").max(120, "Too long"),
  description: z.string().trim().max(2000, "Too long").optional().default(""),
  priority: z.enum(Object.values(COMPLAINT_PRIORITY)).default(COMPLAINT_PRIORITY.MEDIUM),
  /** One of the raiser's houses ("block|houseNumber"), or "" for a common area. */
  house: z.string().trim().max(60).optional().default(""),
})

/** Staff set the status (with a note); the raiser withdraws an open complaint or reopens a resolved one. */
export const updateComplaintSchema = z.object({
  action: z.enum(["status", "withdraw", "reopen"]),
  status: z.enum(Object.values(COMPLAINT_STATUS)).optional(),
  note: z.string().trim().max(500, "Too long").optional().default(""),
})

export const listComplaintsQuerySchema = z.object({
  status: z.enum(Object.values(COMPLAINT_STATUS)).optional().or(blankToUndefined),
  category: z.enum(Object.values(COMPLAINT_CATEGORY)).optional().or(blankToUndefined),
  societyId: objectId.optional().or(blankToUndefined),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
})

export type RaiseComplaintInput = z.input<typeof raiseComplaintSchema>
export type RaiseComplaintValues = z.output<typeof raiseComplaintSchema>
export type UpdateComplaintValues = z.output<typeof updateComplaintSchema>
export type ListComplaintsQuery = z.output<typeof listComplaintsQuerySchema>
