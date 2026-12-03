import { z } from "zod"
import { HOUSE_ROLES } from "@/lib/constants/roles"
import { email, firstName, lastName } from "@/lib/validations/auth"
import { houseNumber, moreHousesSchema, refineNoDuplicateHouses } from "@/lib/validations/request"

/** Self-registration through a society's join link / QR code: owners and tenants only, with their house(s). */
export const joinSocietySchema = z
  .object({
    firstName,
    lastName,
    email,
    role: z.enum(HOUSE_ROLES, { error: "Select owner or tenant" }),
    block: z.string().trim().max(30, "Too long").optional().default(""),
    houseNumber,
    /** More houses of the same person, in the same request (one approval, one email). */
    moreHouses: moreHousesSchema,
  })
  .superRefine(refineNoDuplicateHouses)

/** Admin/committee: turn the join link on or off. */
export const updateJoinLinkSchema = z.object({ enabled: z.boolean() })

export type JoinSocietyInput = z.input<typeof joinSocietySchema>
export type JoinSocietyValues = z.output<typeof joinSocietySchema>
