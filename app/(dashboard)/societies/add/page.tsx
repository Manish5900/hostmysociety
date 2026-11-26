import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"
import { SocietyForm } from "@/components/dashboard/societies/society-form"
import { buttonVariants } from "@/components/ui/button"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"

export default async function OnboardSocietyPage() {
  await requireUser([UserRole.SuperAdmin])
  return (
    <>
      <div className="flex items-start gap-2">
        <Link href="/societies" aria-label="Back to societies" className={buttonVariants({ variant: "ghost", size: "icon" })}>
          <ArrowLeftIcon />
        </Link>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Onboard society</h2>
        </div>
      </div>
      <SocietyForm mode="create" />
    </>
  )
}
