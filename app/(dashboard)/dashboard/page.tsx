import { SocietyOverview } from "@/components/dashboard/overview/society-overview"
import { SuperAdminOverview } from "@/components/dashboard/overview/super-admin-overview"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"

export default async function DashboardPage() {
  const user = await requireUser()
  return user.role === UserRole.SuperAdmin ? <SuperAdminOverview /> : <SocietyOverview />
}
