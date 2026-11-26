import { createHash, timingSafeEqual } from "node:crypto"
import { env } from "@/lib/env"

export const SUPER_ADMIN_HEADER = "x-super-admin-key"

const digest = (value: string) => createHash("sha256").update(value).digest()

/**
 * True when the request carries the correct SUPER_ADMIN_KEY.
 * The key lives only in the environment (never in the DB), so no user action,
 * deactivation or role change can revoke or alter it. Disabled if the key is unset.
 */
export function isSuperAdmin(request: Request) {
  const expected = env.superAdminKey
  const provided = request.headers.get(SUPER_ADMIN_HEADER)
  if (!expected || !provided) return false
  // Hash both sides so comparison is constant-time regardless of length.
  return timingSafeEqual(digest(provided), digest(expected))
}
