import { SignJWT, jwtVerify } from "jose"
import { env } from "@/lib/env"

export type TokenPurpose = "access" | "password-reset"

export type TokenPayload = {
  sub: string
  purpose: TokenPurpose
  /** user.tokenVersion at issue time */
  tv: number
  role?: string
}

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7
export const RESET_TOKEN_TTL_SECONDS = 60 * 10

const key = () => new TextEncoder().encode(env.authSecret)

export function signToken(payload: TokenPayload, ttlSeconds: number) {
  return new SignJWT({ purpose: payload.purpose, tv: payload.tv, role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key())
}

export async function verifyToken(token: string, purpose: TokenPurpose): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] })
    if (payload.purpose !== purpose || !payload.sub || typeof payload.tv !== "number") return null
    return { sub: payload.sub, purpose, tv: payload.tv, role: payload.role as string | undefined }
  } catch {
    return null
  }
}
