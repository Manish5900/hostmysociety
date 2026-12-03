import { z } from "zod"
import { canHaveHouses, isHouseRole, MEMBER_ROLES } from "@/lib/constants/roles"
import { email, firstName, lastName } from "@/lib/validations/auth"
import { moreHousesSchema, refineNoDuplicateHouses } from "@/lib/validations/request"

const optionalText = (max: number) => z.string().trim().max(max, "Too long").optional().default("")

/** Invite payload. A house is required for owners and tenants, optional for committee members and admins; all may have several. */
export const inviteMemberSchema = z
  .object({
    firstName,
    lastName,
    email,
    role: z.enum(MEMBER_ROLES, { error: "Select a role" }),
    block: optionalText(30),
    houseNumber: optionalText(5).refine((v) => !v || /^[A-Za-z0-9-]+$/.test(v), "Letters, numbers and - only"),
    /** Owners, tenants, committee members, admins: more houses for the same person, in the same request. */
    moreHouses: moreHousesSchema,
  })
  .superRefine((data, ctx) => {
    if (canHaveHouses(data.role)) refineNoDuplicateHouses(data, ctx)
    // Owners and tenants need a house; committee members and admins may have one.
    if (!isHouseRole(data.role)) return
    if (!data.block) ctx.addIssue({ code: "custom", message: "Select a block/wing", path: ["block"] })
    if (!data.houseNumber) ctx.addIssue({ code: "custom", message: "House number is required", path: ["houseNumber"] })
  })

export const listMembersQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  role: z.enum(MEMBER_ROLES).optional().or(z.literal("").transform(() => undefined)),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
})

export type InviteMemberInput = z.input<typeof inviteMemberSchema>
export type InviteMemberValues = z.output<typeof inviteMemberSchema>
export type ListMembersQuery = z.output<typeof listMembersQuerySchema>
