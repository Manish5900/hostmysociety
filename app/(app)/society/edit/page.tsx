import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"
import { SocietyForm } from "@/components/dashboard/societies/society-form"
import { SocietyStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { buttonVariants } from "@/components/ui/button"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"
import { getSociety, toSocietyFormValues } from "@/lib/society"

/** Society admins: edit their own society's details and structure (blocks, floors, houses). Name, type, city, state and pincode are locked. */
export default async function EditMySocietyPage() {
  const user = await requireUser([UserRole.Admin])
  const societyId = user.society?.toString()
  const society = societyId ? await getSociety(societyId) : null
  if (!societyId || !society) notFound()

  return (
    <>
      <div className="flex items-start gap-2">
        <Link href="/society" aria-label="Back to society details" className={buttonVariants({ variant: "ghost", size: "icon" })}>
          <ArrowLeftIcon />
        </Link>
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            Edit {society.name}
            <SocietyStatusBadge status={society.status} />
          </h2>
          <p className="text-sm text-muted-foreground">
            Update your society&apos;s address, contact and structure (blocks, floors and houses). Blocks that members live in can&apos;t be removed.
          </p>
        </div>
      </div>
      <SocietyForm
        mode="edit"
        societyId={societyId}
        initialValues={toSocietyFormValues(society)}
        cancelHref="/society"
        afterSaveHref="/society"
        restricted
      />
    </>
  )
}
