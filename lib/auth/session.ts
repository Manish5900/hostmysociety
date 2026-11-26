import { cache } from "react"
import { cookies, headers } from "next/headers"
import { connectDB } from "@/lib/db"
import { env } from "@/lib/env"
import { ACCESS_TOKEN_TTL_SECONDS, signToken, verifyToken } from "@/lib/auth/jwt"
import { User, type UserDocument } from "@/models/user"

export const AUTH_COOKIE = "token"

/** Sets the auth cookie and returns the JWT (for API clients that use a Bearer header). */
export async function createSession(user: UserDocument) {
  const token = await signToken(
    { sub: user._id.toString(), purpose: "access", tv: user.tokenVersion, role: user.role },
    ACCESS_TOKEN_TTL_SECONDS
  )
  const store = await cookies()
  store.set(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  })
  return token
}

export async function destroySession() {
  const store = await cookies()
  store.delete(AUTH_COOKIE)
}

/**
 * Returns the signed-in user, or null if there is no valid session.
 * Wrapped in React `cache` so several Server Components in one request share a single lookup.
 */
export const getCurrentUser = cache(async (): Promise<UserDocument | null> => {
  const bearer = (await headers()).get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]
  const token = bearer ?? (await cookies()).get(AUTH_COOKIE)?.value
  if (!token) return null

  const payload = await verifyToken(token, "access")
  if (!payload) return null

  await connectDB()
  const user = await User.findById(payload.sub)
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) return null
  return user
})
