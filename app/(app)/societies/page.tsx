import Link from "next/link"
import { PlusIcon } from "lucide-react"
import { SocietiesTable } from "@/components/dashboard/societies-table"
import { buttonVariants } from "@/components/ui/button"
import { requireUser } from "@/lib/auth/guards"
import { UserRole } from "@/lib/constants/roles"

export default async function SocietiesPage() {
  await requireUser([UserRole.SuperAdmin])
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Societies</h2>
        </div>
        <Link href="/societies/add" className={buttonVariants()}>
          <PlusIcon />
          Onboard
        </Link>
      </div>
      <SocietiesTable />
    </>
  )
}
