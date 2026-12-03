import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/auth/session"
import { DASHBOARD_ROLES, hasDashboardAccess, homePath, type UserRole } from "@/lib/constants/roles"

/**
 * For Server Components: returns the signed-in user if their role is allowed,
 * otherwise redirects (to /signin when signed out, to the role's landing page, or the site home when the role isn't allowed).
 */
export async function requireUser(roles: readonly UserRole[] = DASHBOARD_ROLES) {
  const user = await getCurrentUser()
  if (!user) redirect("/signin")
  if (!roles.includes(user.role)) {
    redirect(hasDashboardAccess(user.role) ? homePath(user.role) : "/")
  }
  return user
}
