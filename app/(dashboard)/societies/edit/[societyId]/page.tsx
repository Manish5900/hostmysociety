import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"
import { SocietyForm } from "@/components/dashboard/societies/society-form"
import { SocietyStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { buttonVariants } from "@/components/ui/button"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"
import { findSocietyAdmins, getSociety, toSocietyFormValues } from "@/lib/society"

export default async function EditSocietyPage({ params, searchParams }: PageProps<"/societies/edit/[societyId]">) {
  await requireUser([UserRole.SuperAdmin])
  const { societyId } = await params
  const society = await getSociety(societyId)
  if (!society) notFound()
  // Links from the societies list add ?from=list; otherwise return to the society's view page.
  const { from } = await searchParams
  const returnHref = from === "list" ? "/societies" : `/societies/${societyId}`

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="flex items-start gap-2">
          <Link
            href={returnHref}
            aria-label={from === "list" ? "Back to societies" : "Back to society"}
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            <ArrowLeftIcon />
          </Link>
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
              Edit {society.name}
              <SocietyStatusBadge status={society.status} />
            </h2>
          </div>
        </div>
      </div>
      <SocietyForm
        mode="edit"
        societyId={societyId}
        initialValues={toSocietyFormValues(society)}
        cancelHref={returnHref}
        admins={await findSocietyAdmins(societyId)}
      />
    </>
  )
}
