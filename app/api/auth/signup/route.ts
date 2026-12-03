import { z } from "zod"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { ApiError, json, parseBody, route } from "@/lib/api"
import { hashPassword } from "@/lib/auth/password"
import { createSession } from "@/lib/auth/session"
import { connectDB } from "@/lib/db"
import { signUpSchema } from "@/lib/validations/auth"
import { Society } from "@/models/society"
import { User, toPublicUser } from "@/models/user"

const bodySchema = z.intersection(
  signUpSchema,
  z.object({ societyId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid society").optional() })
)

export const POST = route(async (request) => {
  const { firstName, lastName, email, password, role, block, houseNumber, societyId } = await parseBody(request, bodySchema)
  await connectDB()

  const normalizedEmail = email.toLowerCase()
  if (await User.exists({ email: normalizedEmail })) {
    throw new ApiError(409, "An account with this email already exists")
  }
  if (societyId && !(await Society.exists({ _id: societyId, status: { $ne: SOCIETY_STATUS.INACTIVE } }))) {
    throw new ApiError(404, "Society not found")
  }

  let user
  try {
    user = await User.create({
      firstName,
      lastName,
      email: normalizedEmail,
      passwordHash: await hashPassword(password),
      role,
      houses: houseNumber ? [{ block: block || undefined, houseNumber }] : [],
      society: societyId,
    })
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new ApiError(409, "An account with this email already exists")
    }
    throw error
  }

  const token = await createSession(user)
  return json({ user: toPublicUser(user), token }, { status: 201 })
})
