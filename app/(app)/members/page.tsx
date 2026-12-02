import { MembersTable, type MembersSociety } from "@/components/dashboard/members/members-table"
import { requireUser } from "@/lib/auth/guards"
import type { SocietyStatus } from "@/lib/constants/config"
import { actsDirectly } from "@/lib/constants/requests"
import { getInvitableRoles, MEMBER_MANAGER_ROLES, UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { adminSlotsLeft } from "@/lib/society-admin"
import { Society } from "@/models/society"

export default async function MembersPage() {
  const user = await requireUser(MEMBER_MANAGER_ROLES)
  const role = user.role as UserRole
  const isOwner = role === UserRole.Owner

  // Super admin picks any society; everyone else manages their own.
  await connectDB()
  const filter = role === UserRole.SuperAdmin ? {} : user.society ? { _id: user.society } : null
  const docs = filter ? await Society.find(filter).select("name status blocks AdminAllowed").sort({ name: 1 }) : []
  const societies: MembersSociety[] = await Promise.all(
    docs.map(async (society) => ({
      id: society._id.toString(),
      name: society.name,
      status: society.status as SocietyStatus,
      blocks: society.blocks.map((block) => block.name).filter((name): name is string => !!name),
      adminSlotsLeft: await adminSlotsLeft(society),
    }))
  )

  const ownerHouse =
    isOwner && user.block && user.houseNumber ? { block: user.block, houseNumber: user.houseNumber } : undefined

  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{isOwner ? "Tenants" : "Members"}</h2>
        <p className="text-sm text-muted-foreground">
          {isOwner
            ? "Add, change or remove the tenants of your house. Each change is approved by the admin or committee."
            : actsDirectly(role)
              ? "Invite residents and staff to the society. Each gets an email with their own password."
              : "Invite, change or remove residents and staff. Each change is approved by the admin or another committee member."}
        </p>
      </div>
      <MembersTable
        societies={societies}
        invitableRoles={getInvitableRoles(role)}
        ownerHouse={ownerHouse}
        // Owners manage their tenants; everyone else here manages owners and tenants.
        changeableRoles={isOwner ? [UserRole.Tenant] : [UserRole.Owner, UserRole.Tenant]}
        needsApproval={!actsDirectly(role)}
      />
    </>
  )
}
