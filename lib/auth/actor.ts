import { ApiError } from "@/lib/api"
import { getCurrentUser } from "@/lib/auth/session"
import { isSuperAdmin } from "@/lib/auth/super-admin"
import { UserRole } from "@/lib/constants/roles"
import type { UserDocument } from "@/models/user"

/**
 * `super-admin` covers both the env key (no `user`) and a signed-in super admin account.
 */
export type Actor = { kind: "super-admin"; user?: UserDocument } | { kind: "user"; user: UserDocument }

/** Resolves who is calling: the super admin key takes precedence over a user session. */
export async function requireActor(request: Request): Promise<Actor> {
  if (isSuperAdmin(request)) return { kind: "super-admin" }
  const user = await getCurrentUser()
  if (!user) throw new ApiError(401, "Not authenticated")
  if (user.role === UserRole.SuperAdmin) return { kind: "super-admin", user }
  return { kind: "user", user }
}

/**
 * Super admins can act in any society; regular users only in their own.
 * Use this in every endpoint that touches a specific society.
 */
export function assertSocietyAccess(actor: Actor, societyId: string) {
  if (actor.kind === "super-admin") return
  if (actor.user.society?.toString() !== societyId) throw new ApiError(403, "You don't have access to this society")
}

export function assertSuperAdmin(actor: Actor) {
  if (actor.kind !== "super-admin") throw new ApiError(403, "Super admin access required")
}

/** The caller's role; the env super admin key counts as super admin. */
export const actorRole = (actor: Actor): UserRole =>
  actor.kind === "super-admin" ? UserRole.SuperAdmin : (actor.user.role as UserRole)
