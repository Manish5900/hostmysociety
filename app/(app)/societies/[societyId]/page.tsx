import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, PencilIcon } from "lucide-react"
import { SocietyBlocksCard, SocietyInfoCard } from "@/components/dashboard/societies/society-details-cards"
import { SocietyMoreActions } from "@/components/dashboard/societies/society-more-actions"
import { SocietyAdminsCard } from "@/components/dashboard/societies/society-admins-card"
import { SocietyStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { buttonVariants } from "@/components/ui/button"
import { requireUser } from "@/lib/auth/guards"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { UserRole } from "@/lib/constants/roles"
import { DEFAULT_NO_OF_ADMIN_ALLOWED } from "@/lib/constants/society"
import { findSocietyAdmins, getSociety } from "@/lib/society"

export default async function SocietyDetailsPage({ params }: PageProps<"/societies/[societyId]">) {
  await requireUser([UserRole.SuperAdmin])
  const { societyId } = await params
  const society = await getSociety(societyId)
  if (!society) notFound()
  const admins = await findSocietyAdmins(societyId)
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2">
          <Link href="/societies" aria-label="Back to societies" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ArrowLeftIcon />
          </Link>
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
              {society.name}
              <SocietyStatusBadge status={society.status} />
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/societies/edit/${societyId}`} className={buttonVariants()}>
            <PencilIcon />
            Edit
          </Link>
          <SocietyMoreActions society={{ id: societyId, name: society.name, status: society.status }} />
        </div>
      </div>

      <SocietyInfoCard society={society} />

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <SocietyBlocksCard society={society} />

        <SocietyAdminsCard
          societyId={societyId}
          admins={admins}
          canInvite={society.status !== SOCIETY_STATUS.INACTIVE}
          adminLimit={society.adminAllowed ?? DEFAULT_NO_OF_ADMIN_ALLOWED}
        />
      </div>
    </>
  )
}
