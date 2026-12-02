import { z } from "zod"
import {
  CHANGE_REQUEST_TYPES,
  OCCUPANCY,
  REMOVE_REQUEST_TYPES,
  REQUEST_STATUS,
  REQUEST_TYPE,
} from "@/lib/constants/requests"
import { email, firstName, lastName } from "@/lib/validations/auth"

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id")
const note = z.string().trim().max(200, "Too long").optional().default("")
const blankToUndefined = z.literal("").transform(() => undefined)

export const houseNumber = z
  .string()
  .trim()
  .min(1, "House number is required")
  .max(5, "Too long")
  .regex(/^[A-Za-z0-9-]+$/, "Letters, numbers and - only")

/** Block/wing and house number a user asks to be set. Block may be blank for societies without named blocks. */
export const houseDetailsSchema = z.object({
  block: z.string().trim().max(30, "Too long").default(""),
  houseNumber,
})

export const personSchema = z.object({ firstName, lastName, email })

/** Requests raised from the Members page or Settings (adds come from the invite form instead). */
export const raiseRequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(REMOVE_REQUEST_TYPES), memberId: objectId, note }),
  z.object({ type: z.enum(CHANGE_REQUEST_TYPES), memberId: objectId, person: personSchema, note }),
  // `memberId`: the owner whose occupancy changes (committee, admin); owners leave it out for their own house.
  z.object({
    type: z.literal(REQUEST_TYPE.OCCUPANCY_CHANGE),
    occupancy: z.enum(Object.values(OCCUPANCY)),
    memberId: objectId.optional(),
    note,
  }),
])

export const reviewRequestSchema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(200, "Too long").optional().default(""),
})

export const listRequestsQuerySchema = z.object({
  status: z.enum(Object.values(REQUEST_STATUS)).optional().or(blankToUndefined),
  type: z.enum(Object.values(REQUEST_TYPE)).optional().or(blankToUndefined),
  societyId: objectId.optional().or(blankToUndefined),
  /** Sort by request date or by the requester's name. Default: pending oldest first, otherwise newest first. */
  sortBy: z.enum(["createdAt", "requestedBy"]).optional().or(blankToUndefined),
  sortDir: z.enum(["asc", "desc"]).optional().or(blankToUndefined),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
})

export type HouseDetailsInput = z.input<typeof houseDetailsSchema>
export type HouseDetailsValues = z.output<typeof houseDetailsSchema>
export type PersonValues = z.output<typeof personSchema>
export type RaiseRequestInput = z.input<typeof raiseRequestSchema>
export type RaiseRequestValues = z.output<typeof raiseRequestSchema>
export type ReviewRequestValues = z.output<typeof reviewRequestSchema>
export type ListRequestsQuery = z.output<typeof listRequestsQuerySchema>
