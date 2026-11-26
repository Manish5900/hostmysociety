import { ApiError, json, parseBody, route } from "@/lib/api"
import { getDummyHash, verifyPassword } from "@/lib/auth/password"
import { createSession } from "@/lib/auth/session"
import { connectDB } from "@/lib/db"
import { activateSocietyOnAdminSignIn } from "@/lib/society-admin"
import { signInSchema } from "@/lib/validations/auth"
import { User, toPublicUser } from "@/models/user"

export const POST = route(async (request) => {
  const { email, password } = await parseBody(request, signInSchema)
  await connectDB()

  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash")
  // Always run a hash comparison so timing doesn't reveal whether the email exists.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()))
  if (!user || !valid) throw new ApiError(401, "Invalid email or password")
  if (!user.isActive) throw new ApiError(403, "This account has been deactivated")

  user.lastLoginAt = new Date()
  await user.save()
  await activateSocietyOnAdminSignIn(user)
  const token = await createSession(user)
  return json({ user: toPublicUser(user), token })
})
