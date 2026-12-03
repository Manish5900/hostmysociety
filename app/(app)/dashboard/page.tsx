import { SocietyOverview } from "@/components/dashboard/overview/society-overview"
import { SuperAdminOverview } from "@/components/dashboard/overview/super-admin-overview"
import { requireUser } from "@/lib/auth/guards"
import { STAFF_ROLES, UserRole } from "@/lib/constants/roles"

export default async function DashboardPage() {
  // Residents land on /home instead.
  const user = await requireUser(STAFF_ROLES)
  return user.role === UserRole.SuperAdmin ? <SuperAdminOverview /> : <SocietyOverview canManageSociety={user.role === UserRole.Admin} />
}
