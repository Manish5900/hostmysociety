import { RequestsTable } from "@/components/dashboard/requests/requests-table"
import { requireUser } from "@/lib/auth/guards"
import { isRequestReviewer, REQUEST_TYPES_BY_ROLE } from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { Society } from "@/models/society"

export default async function RequestsPage() {
  const user = await requireUser()
  const isReviewer = isRequestReviewer(user.role)

  // The super admin reviews every society and can filter by one.
  let societies: { id: string; name: string }[] | undefined
  if (user.role === UserRole.SuperAdmin) {
    await connectDB()
    const docs = await Society.find().select("name").sort({ name: 1 })
    societies = docs.map((society) => ({ id: society._id.toString(), name: society.name }))
  }

  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{isReviewer ? "Requests" : "My requests"}</h2>
        <p className="text-sm text-muted-foreground">
          {isReviewer
            ? "Approve or reject house details, member additions, removals, changes and occupancy changes."
            : "Requests you've sent and their status."}
        </p>
      </div>
      <RequestsTable
        societies={societies}
        isReviewer={isReviewer}
        // Reviewers see every type; others only the types they can raise.
        requestTypes={REQUEST_TYPES_BY_ROLE[user.role as UserRole]}
      />
    </>
  )
}
