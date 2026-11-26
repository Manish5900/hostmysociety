import { ApiError, json, parseBody, route } from "@/lib/api"
import { hashPassword, verifyPassword } from "@/lib/auth/password"
import { createSession, getCurrentUser } from "@/lib/auth/session"
import { connectDB } from "@/lib/db"
import { changePasswordSchema } from "@/lib/validations/auth"
import { User } from "@/models/user"

export const POST = route(async (request) => {
  const current = await getCurrentUser()
  if (!current) throw new ApiError(401, "Not authenticated")

  const { currentPassword, newPassword } = await parseBody(request, changePasswordSchema)
  await connectDB()

  const user = await User.findById(current._id).select("+passwordHash")
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new ApiError(400, "Current password is incorrect", { currentPassword: ["Current password is incorrect"] })
  }

  user.passwordHash = await hashPassword(newPassword)
  user.tokenVersion += 1 // invalidates other devices
  await user.save()
  await createSession(user) // keep this device signed in

  return json({ message: "Password changed" })
})
