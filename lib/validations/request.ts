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

const block = z.string().trim().max(30, "Too long").default("")

/** One of a member's houses (block may be blank for societies without named blocks). */
export const houseRefSchema = z.object({ block, houseNumber })

/** Most houses one request may carry. */
export const MAX_HOUSES_PER_REQUEST = 10

const houseKeyOf = (house: { block?: string; houseNumber?: string }) =>
  `${(house.block ?? "").toLowerCase()}|${(house.houseNumber ?? "").toLowerCase()}`

/** Houses after the first one in a single request (one approval, one email). */
export const moreHousesSchema = z.array(houseRefSchema).max(MAX_HOUSES_PER_REQUEST - 1, "Too many houses").default([])

/** Flags a house in `moreHouses` that repeats the first house or one before it. */
export function refineNoDuplicateHouses(
  data: { block?: string; houseNumber?: string; moreHouses?: { block: string; houseNumber: string }[] },
  ctx: z.RefinementCtx
) {
  const seen = new Set(data.houseNumber ? [houseKeyOf(data)] : [])
  data.moreHouses?.forEach((house, index) => {
    const key = houseKeyOf(house)
    if (seen.has(key)) ctx.addIssue({ code: "custom", message: "Already added above", path: ["moreHouses", index, "houseNumber"] })
    seen.add(key)
  })
}

/**
 * Houses a user asks to be added (the first plus `moreHouses`, one House add request), or (with `from`)
 * one of their verified houses to change to it. Block may be blank for societies without named blocks.
 */
export const houseDetailsSchema = z
  .object({
    block,
    houseNumber,
    moreHouses: moreHousesSchema,
    from: houseRefSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.from && data.moreHouses.length) {
      ctx.addIssue({ code: "custom", message: "Change one house at a time", path: ["moreHouses"] })
    }
    refineNoDuplicateHouses(data, ctx)
  })

/** Settings "Add houses" form: several new houses at once, sent as one House add request. */
export const addHousesSchema = z.object({
  houses: z
    .array(houseRefSchema)
    .min(1)
    .max(MAX_HOUSES_PER_REQUEST)
    .superRefine((houses, ctx) => {
      const seen = new Set<string>()
      houses.forEach((house, index) => {
        const key = `${house.block.toLowerCase()}|${house.houseNumber.toLowerCase()}`
        if (seen.has(key)) ctx.addIssue({ code: "custom", message: "Already added above", path: [index, "houseNumber"] })
        seen.add(key)
      })
    }),
})

export const personSchema = z.object({ firstName, lastName, email })

/** Requests raised from the Members page or Settings (adds come from the invite form instead). */
// `house`: which of the member's houses it is about; may be left out when they have only one.
export const raiseRequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(REMOVE_REQUEST_TYPES), memberId: objectId, house: houseRefSchema.optional(), note }),
  z.object({
    type: z.enum(CHANGE_REQUEST_TYPES),
    memberId: objectId,
    house: houseRefSchema.optional(),
    person: personSchema,
    /** Change owner: the day ownership was legally transferred ("YYYY-MM-DD"); required for owners. */
    transferDate: z.iso.date({ error: "Pick a valid date" }).optional(),
    note,
  }),
  // `memberId`: the owner whose occupancy changes (committee, admin); owners leave it out for their own houses.
  // `tenant`: required when changing to Rented; invited to the house once the change is approved.
  z.object({
    type: z.literal(REQUEST_TYPE.OCCUPANCY_CHANGE),
    occupancy: z.enum(Object.values(OCCUPANCY)),
    memberId: objectId.optional(),
    house: houseRefSchema.optional(),
    tenant: personSchema.optional(),
    /** Rented: the day the house is rented from ("YYYY-MM-DD"); required with `tenant`. */
    rentedFrom: z.iso.date({ error: "Pick a valid date" }).optional(),
    note,
  }),
])

/**
 * Editing a pending request. Which fields apply depends on its type (the rest are ignored):
 * houses (house add/change, adds), `person` (adds, changes), `transferDate` (change owner),
 * `occupancy` + `tenant` (occupancy change), `note` (all).
 */
export const editRequestSchema = z
  .object({
    block: block.optional(),
    houseNumber: houseNumber.optional(),
    moreHouses: moreHousesSchema,
    person: personSchema.optional(),
    transferDate: z.iso.date({ error: "Pick a valid date" }).optional(),
    occupancy: z.enum(Object.values(OCCUPANCY)).optional(),
    tenant: personSchema.optional(),
    rentedFrom: z.iso.date({ error: "Pick a valid date" }).optional(),
    note,
  })
  .superRefine(refineNoDuplicateHouses)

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
export type AddHousesInput = z.input<typeof addHousesSchema>
export type AddHousesValues = z.output<typeof addHousesSchema>
export type HouseRefValues = z.output<typeof houseRefSchema>
export type PersonValues = z.output<typeof personSchema>
export type RaiseRequestInput = z.input<typeof raiseRequestSchema>
export type RaiseRequestValues = z.output<typeof raiseRequestSchema>
export type EditRequestInput = z.input<typeof editRequestSchema>
export type EditRequestValues = z.output<typeof editRequestSchema>
export type ReviewRequestValues = z.output<typeof reviewRequestSchema>
export type ListRequestsQuery = z.output<typeof listRequestsQuerySchema>
