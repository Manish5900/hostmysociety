import { AllHousesTable } from "@/components/dashboard/houses/all-houses-table"
import { HousesBoard } from "@/components/dashboard/houses/houses-board"
import { Card, CardContent } from "@/components/ui/card"
import { requireUser } from "@/lib/auth/guards"
import { STAFF_ROLES } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { listAllHouses, listSocietyHouses, redactForResident, type AllHousesStatus } from "@/lib/house-registry"
import { resolveHousesSociety } from "@/lib/house-pages"
import { Society } from "@/models/society"

const STATUSES: AllHousesStatus[] = ["all", "owned", "rented", "vacant", "unassigned"]
const PAGE_SIZE = 20

/**
 * Every house (from the society structure) with its owner and tenants. Super admin, admin, committee.
 * The super admin sees all societies in a paginated table until they pick one; then (and for everyone else)
 * the society's houses by block and floor.
 */
export default async function HousesPage({ searchParams }: PageProps<"/houses">) {
  const user = await requireUser()
  const isStaff = (STAFF_ROLES as readonly string[]).includes(user.role)
  const params = await searchParams
  const { society, societies } = await resolveHousesSociety(user, params.society)
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "")

  // Super admin, no society picked: all societies.
  if (societies && !society) {
    await connectDB()
    const all = await Society.find().select("name type blocks").sort({ name: 1 })
    const status = (STATUSES as string[]).includes(one(params.status)) ? (one(params.status) as AllHousesStatus) : "all"
    const q = one(params.q)
    const result = await listAllHouses(all, { q, status, page: Number(one(params.page)) || 1, limit: PAGE_SIZE })
    return (
      <>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Houses</h2>
          <p className="text-sm text-muted-foreground">
            Houses of every society with their owners and tenants. Pick a society to see its houses by block and floor.
          </p>
        </div>
        <AllHousesTable result={result} societies={societies} q={q} status={status} />
      </>
    )
  }

  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Houses</h2>
        <p className="text-sm text-muted-foreground">
          {isStaff
            ? `Every house in ${society?.name ?? "the society"} by block and floor, with its owner and tenants. Open a house for its full history.`
            : `Every house in ${society?.name ?? "the society"} by block and floor. Your houses are marked.`}
        </p>
      </div>
      {society ? (
        <HousesBoard
          data={
            isStaff
              ? await listSocietyHouses(society)
              : redactForResident(await listSocietyHouses(society), user.houses.map((h) => ({ block: h.block, houseNumber: h.houseNumber })))
          }
          societies={societies}
          societyId={society._id.toString()}
          restricted={!isStaff}
        />
      ) : (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            You aren&apos;t linked to a society yet, so there are no houses to show.
          </CardContent>
        </Card>
      )}
    </>
  )
}
