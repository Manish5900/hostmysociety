import { z } from "zod"
import { INDIAN_STATES } from "@/lib/constants/app"
import { MANUAL_SOCIETY_STATUSES } from "@/lib/constants/config"
import { SocietyType } from "@/lib/constants/society"

const trimmed = (label: string) => z.string().trim().min(1, `${label} is required`)

/** Optional field that also accepts "" (an empty form input) and turns it into undefined. */
const optional = <S extends z.ZodType<string>>(schema: S) =>
  z
    .union([z.literal(""), schema])
    .optional()
    .transform((value) => value || undefined)

const count = (label: string) =>
  z
    .number({ error: `${label} is required` })
    .int("Must be a whole number")
    .min(0, "Cannot be negative")

const floorSchema = z.object({
  floorNumber: count("Floor number"),
  // 0 allowed, e.g. a ground floor with no houses
  totalHouses: count("Houses"),
})

const blockSchema = z.object({
  // Required for apartments (checked in societyRules); optional for row houses / bungalows.
  name: z.string().trim().max(30, "Too long"),
  // Apartments only. Row houses send an empty list.
  floors: z.array(floorSchema).max(100).default([]),
  // Row houses only. An empty number input (NaN) counts as not given.
  totalHouses: z.preprocess((value) => (Number.isNaN(value) ? undefined : value), count("Houses").optional()),
})

/** Fields shared by every society payload (register, onboard, update). Combine with `societyRules`. */
export const societyFields = {
  name: trimmed("Society name").max(120, "Too long"),
  regNumber: optional(z.string().trim().max(50, "Too long")),
  type: z.enum(SocietyType, { error: "Select the society type" }),
  address: z.object({
    line1: trimmed("Address line 1"),
    line2: optional(z.string().trim()),
    city: trimmed("City"),
    // Stored as the state code from INDIAN_STATES (e.g. "MH").
    state: trimmed("State").refine((value) => INDIAN_STATES.some((state) => state.value === value), "Select a valid state"),
    pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  }),
  blocks: z
    .array(blockSchema)
    .min(1, "Add at least one block")
    .max(50)
    .refine(
      (blocks) => {
        const names = blocks.map((b) => b.name.toLowerCase()).filter(Boolean)
        return new Set(names).size === names.length
      },
      { message: "Block names must be unique" }
    ),
  contact: z
    .object({
      email: optional(z.email("Enter a valid email address")),
      phone: optional(z.string().trim().regex(/^\+?[0-9]{10,13}$/, "Enter a valid phone number")),
    })
    .optional(),
}

type SocietyStructure = {
  type: SocietyType
  blocks: { name: string; floors: { floorNumber: number; totalHouses: number }[]; totalHouses?: number }[]
}

/** Checks blocks against the society type: apartments need floors, row houses need a house count. */
export function societyRules(data: SocietyStructure, ctx: z.RefinementCtx) {
  let totalHouses = 0
  data.blocks.forEach((block, index) => {
    if (data.type === SocietyType.Apartment) {
      if (!block.name) {
        ctx.addIssue({ code: "custom", message: "Block name is required", path: ["blocks", index, "name"] })
      }
      if (block.floors.length === 0) {
        ctx.addIssue({ code: "custom", message: "Add at least one floor", path: ["blocks", index, "floors"] })
      }
      if (new Set(block.floors.map((f) => f.floorNumber)).size !== block.floors.length) {
        ctx.addIssue({
          code: "custom",
          message: "Floor numbers must be unique within a block",
          path: ["blocks", index, "floors"],
        })
      }
      totalHouses += block.floors.reduce((sum, floor) => sum + floor.totalHouses, 0)
    } else if (block.totalHouses === undefined) {
      ctx.addIssue({ code: "custom", message: "Houses is required", path: ["blocks", index, "totalHouses"] })
    } else {
      totalHouses += block.totalHouses
    }
  })
  if (totalHouses < 1) ctx.addIssue({ code: "custom", message: "Society must have at least one house", path: ["blocks"] })
}

export const registerSocietySchema = z.object(societyFields).superRefine(societyRules)

export type RegisterSocietyValues = z.infer<typeof registerSocietySchema>

/** Editing a society: the same fields as registering. Status is changed via the status endpoint. */
export const updateSocietySchema = z.object(societyFields).superRefine(societyRules)

export type UpdateSocietyInput = z.input<typeof updateSocietySchema>
export type UpdateSocietyValues = z.output<typeof updateSocietySchema>

export const listSocietiesQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
})

export const societyStatusSchema = z.object({
  status: z.enum(MANUAL_SOCIETY_STATUSES, { error: `status must be one of: ${MANUAL_SOCIETY_STATUSES.join(", ")}` }),
})
