import { ComplaintsTable } from "@/components/dashboard/complaints/complaints-table"
import { requireUser } from "@/lib/auth/guards"
import { isRequestReviewer } from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { Society } from "@/models/society"

/** Everyone raises complaints; super admin, admins and committee members see and work on all of them. */
export default async function ComplaintsPage() {
  const user = await requireUser()
  const isManager = isRequestReviewer(user.role)

  let societies: { id: string; name: string }[] | undefined
  if (user.role === UserRole.SuperAdmin) {
    await connectDB()
    const docs = await Society.find().select("name").sort({ name: 1 })
    societies = docs.map((society) => ({ id: society._id.toString(), name: society.name }))
  }

  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Complaints</h2>
        <p className="text-sm text-muted-foreground">
          {isManager
            ? "Complaints raised in the society. Update their status so residents know what's happening."
            : "Raise a complaint about water, lift, security, cleaning and more, and follow its status."}
        </p>
      </div>
      <ComplaintsTable
        isManager={isManager}
        societies={societies}
        // The super admin has no society of their own to raise complaints in.
        canRaise={!!user.society && user.role !== UserRole.SuperAdmin}
        houses={user.houses.map((house) => ({ block: house.block ?? "", houseNumber: house.houseNumber }))}
      />
    </>
  )
}
