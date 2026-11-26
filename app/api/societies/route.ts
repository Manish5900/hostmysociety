import { z } from "zod"
import { ApiError, json, paginated, parseBody, route } from "@/lib/api"
import { assertSuperAdmin, requireActor } from "@/lib/auth/actor"
import { INDIAN_STATES } from "@/lib/constants/app"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { connectDB } from "@/lib/db"
import {
  assertCanBeSocietyAdmin,
  createSocietyAdmin,
  sendAdminCredentials,
  type AdminRecipient,
  type PendingAdmin,
} from "@/lib/society-admin"
import { calculateHouseTotals } from "@/lib/society-houses"
import { onboardSocietySchema, type SocietyAdminValues } from "@/lib/validations/admin"
import { listSocietiesQuerySchema } from "@/lib/validations/society"
import { Society } from "@/models/society"

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * Lists societies, newest first. Super admin only.
 * Query: `q` (matches name, registration number, city, state, pincode), `page`, `limit`.
 */
export const GET = route(async (request) => {
  assertSuperAdmin(await requireActor(request))

  const params = Object.fromEntries(new URL(request.url).searchParams)
  const parsed = listSocietiesQuerySchema.safeParse(params)
  if (!parsed.success) throw new ApiError(400, "Invalid query", z.flattenError(parsed.error).fieldErrors)
  const { q, page, limit } = parsed.data

  const pattern = q && new RegExp(escapeRegex(q), "i")
  // States are stored as codes, so also match societies whose state name matches the search.
  const stateCodes = pattern ? INDIAN_STATES.filter((state) => pattern.test(state.label)).map((state) => state.value) : []
  const filter = pattern
    ? {
        $or: [
          ...["name", "regNumber", "address.city", "address.state", "address.pincode"].map((field) => ({
            [field]: pattern,
          })),
          { "address.state": { $in: stateCodes } },
        ],
      }
    : {}

  await connectDB()
  const [societies, total] = await Promise.all([
    Society.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Society.countDocuments(filter),
  ])

  return paginated(societies, { page, limit, total })
})

/**
 * Onboards a society together with its admins (`admins: [{ firstName, lastName, email }]`). Super admin only.
 * Each new admin is emailed their own random password. With no admins, an admin account is
 * created on the society's contact email and the sign-in details are sent there.
 * Responds with `{ message, emailSent, data: { id, status } }`.
 * The society starts as `invited` and becomes `active` when one of its admins signs in.
 * A failed email is recorded on that admin, who can be re-invited from the Admins section.
 */
export const POST = route(async (request) => {
  assertSuperAdmin(await requireActor(request))

  const { admins: adminInputs, ...data } = await parseBody(request, onboardSocietySchema)
  await connectDB()

  if (data.regNumber && (await Society.exists({ regNumber: data.regNumber }))) {
    throw new ApiError(409, "A society with this registration number already exists", {
      regNumber: ["Already registered"],
    })
  }

  const recipient: AdminRecipient = adminInputs.length ? "admin" : "society"
  const targets: { values: SocietyAdminValues; field: string }[] = adminInputs.length
    ? adminInputs.map((values, index) => ({ values, field: `admins.${index}.email` }))
    : [
        {
          // Validation guarantees a contact email when no admin is given.
          values: { firstName: data.name.slice(0, 50), lastName: "Admin", email: data.contact!.email! },
          field: "contact.email",
        },
      ]

  // Check every login email before creating the society so a taken one is reported up front.
  for (const { values, field } of targets) await assertCanBeSocietyAdmin(values.email, undefined, field)

  const { blocks, totalSocietyHouses } = calculateHouseTotals(data.type, data.blocks)
  if (totalSocietyHouses < 1) throw new ApiError(400, "Society must have at least one house")
  const society = await Society.create({
    ...data,
    blocks,
    totalSocietyHouses,
    status: SOCIETY_STATUS.INVITED,
  })

  const pending: PendingAdmin[] = []
  for (const { values, field } of targets) pending.push(await createSocietyAdmin(society, values, recipient, field))
  const failedEmails = await sendAdminCredentials(society, pending)

  const sent = pending.map(({ admin }) => admin.email).filter((email) => !failedEmails.includes(email))
  const message = [
    `${society.name} onboarded.`,
    sent.length && `Sign-in details sent to ${sent.join(", ")}.`,
    failedEmails.length &&
      `Couldn't send the invitation to ${failedEmails.join(", ")}; resend it from the society's Admins section.`,
  ]
    .filter(Boolean)
    .join(" ")

  return json({ message, emailSent: failedEmails.length === 0, data: { id: society.id, status: society.status } }, { status: 201 })
})
