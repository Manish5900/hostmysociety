import { ApiError, json, parseBody, route } from "@/lib/api"
import { hashPassword } from "@/lib/auth/password"
import { isSuperAdmin } from "@/lib/auth/super-admin"
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { createSuperAdminSchema } from "@/lib/validations/admin"
import { User, toPublicUser } from "@/models/user"

/**
 * One-time bootstrap of the super admin account. Requires the SUPER_ADMIN_KEY header.
 * Only one super admin may exist; afterwards they sign in through /api/auth/signin.
 */
export const POST = route(async (request) => {
  if (!isSuperAdmin(request)) throw new ApiError(403, "Super admin key required")

  const { firstName, lastName, email, password } = await parseBody(request, createSuperAdminSchema)
  await connectDB()
  await User.createIndexes() // ensure the single-super-admin index exists before relying on it

  if (await User.exists({ role: UserRole.SuperAdmin })) throw new ApiError(409, "A super admin already exists")
  if (await User.exists({ email: email.toLowerCase() })) {
    throw new ApiError(409, "An account with this email already exists", { email: ["Already registered"] })
  }

  let user
  try {
    user = await User.create({
      firstName,
      lastName,
      email: email.toLowerCase(),
      passwordHash: await hashPassword(password),
      role: UserRole.SuperAdmin,
    })
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new ApiError(409, "A super admin already exists")
    throw error
  }

  return json({ user: toPublicUser(user) }, { status: 201 })
})
