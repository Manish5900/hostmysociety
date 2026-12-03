import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, PencilIcon } from "lucide-react"
import { SocietyBlocksCard, SocietyInfoCard } from "@/components/dashboard/societies/society-details-cards"
import { SocietyAdminsCard } from "@/components/dashboard/societies/society-admins-card"
import { SocietyStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { buttonVariants } from "@/components/ui/button"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"
import { DEFAULT_NO_OF_ADMIN_ALLOWED } from "@/lib/constants/society"
import { findSocietyAdmins, getSociety } from "@/lib/society"

/** Society admins: their society's details and structure, with Edit (opened from the Dashboard). */
export default async function MySocietyPage() {
  const user = await requireUser([UserRole.Admin])
  const societyId = user.society?.toString()
  const society = societyId ? await getSociety(societyId) : null
  if (!societyId || !society) notFound()

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2">
          <Link href="/dashboard" aria-label="Back to dashboard" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ArrowLeftIcon />
          </Link>
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {society.name}
            <SocietyStatusBadge status={society.status} />
          </h2>
        </div>
        <Link href="/society/edit" className={buttonVariants()}>
          <PencilIcon />
          Edit
        </Link>
      </div>
      <SocietyInfoCard society={society} />
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <SocietyBlocksCard society={society} />
        {/* Same layout as the super admin's view; admins can only look. */}
        <SocietyAdminsCard
          societyId={societyId}
          admins={await findSocietyAdmins(societyId)}
          canInvite={false}
          adminLimit={society.adminAllowed ?? DEFAULT_NO_OF_ADMIN_ALLOWED}
          readOnly
        />
      </div>
    </>
  )
}
