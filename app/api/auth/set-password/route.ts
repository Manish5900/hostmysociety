import { ApiError, json, parseBody, route } from "@/lib/api"
import { verifyToken } from "@/lib/auth/jwt"
import { hashPassword } from "@/lib/auth/password"
import { connectDB } from "@/lib/db"
import { setPasswordSchema } from "@/lib/validations/auth"
import { User } from "@/models/user"

export const POST = route(async (request) => {
  const { resetToken, password } = await parseBody(request, setPasswordSchema)

  const payload = await verifyToken(resetToken, "password-reset")
  if (!payload) throw new ApiError(400, "Reset session expired. Please start again.")

  await connectDB()
  const user = await User.findById(payload.sub)
  // tokenVersion check makes the reset token single-use.
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    throw new ApiError(400, "Reset session expired. Please start again.")
  }

  user.passwordHash = await hashPassword(password)
  user.tokenVersion += 1 // signs out every existing session
  await user.save()

  return json({ message: "Password updated. You can now sign in." })
})
