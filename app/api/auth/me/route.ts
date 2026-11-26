import { ApiError, json, route } from "@/lib/api"
import { getCurrentUser } from "@/lib/auth/session"
import { toPublicUser } from "@/models/user"

export const GET = route(async () => {
  const user = await getCurrentUser()
  if (!user) throw new ApiError(401, "Not authenticated")
  return json({ user: toPublicUser(user) })
})
