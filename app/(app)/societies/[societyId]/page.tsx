import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, PencilIcon } from "lucide-react"
import { SocietyMoreActions } from "@/components/dashboard/societies/society-more-actions"
import { SocietyAdminsCard } from "@/components/dashboard/societies/society-admins-card"
import { SocietyStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { DateTime } from "@/components/shared/date-time"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireUser } from "@/lib/auth/guards"
import { getStateLabel } from "@/lib/constants/app"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { UserRole } from "@/lib/constants/roles"
import { DEFAULT_NO_OF_ADMIN_ALLOWED, SOCIETY_TYPE_LABELS, SocietyType } from "@/lib/constants/society"
import { findSocietyAdmins, getSociety } from "@/lib/society"

const floorLabel = (floorNumber: number) => (floorNumber === 0 ? "G" : String(floorNumber))

export default async function SocietyDetailsPage({ params }: PageProps<"/societies/[societyId]">) {
  await requireUser([UserRole.SuperAdmin])
  const { societyId } = await params
  const society = await getSociety(societyId)
  if (!society) notFound()
  const admins = await findSocietyAdmins(societyId)
  const isApartment = society.type !== SocietyType.RowHouse

  const { contact } = society
  const address = {
    line1: society.address?.line1 ?? "",
    line2: society.address?.line2 ?? "",
    city: society.address?.city ?? "",
    state: getStateLabel(society.address?.state ?? ""),
    pincode: society.address?.pincode ?? "",
  }
  const details = [
    { label: "Type", value: SOCIETY_TYPE_LABELS[society.type as SocietyType] },
    { label: "Registration number", value: society.regNumber || "—" },
    { label: "Total houses", value: society.totalSocietyHouses.toLocaleString("en-IN") },
    { label: "Blocks", value: society.blocks.length },
    { label: "Onboarded", value: <DateTime value={society.createdAt} className="[&>span:first-child]:text-foreground" /> },
    {
      label: "Address",
      value: [address.line1, address.line2, `${address.city}, ${address.state} ${address.pincode}`]
        .filter(Boolean)
        .join(", "),
      wide: true,
    },
    { label: "Contact email", value: contact?.email || "—" },
    { label: "Contact phone", value: contact?.phone || "—" },
  ]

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

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {details.map((item) => (
              <div key={item.label} className={item.wide ? "space-y-1 sm:col-span-2" : "space-y-1"}>
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                <dd className="text-sm font-medium break-words">{item.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{isApartment ? "Blocks & floors" : "Blocks / Wings"}</CardTitle>
            <CardDescription>
              {isApartment ? "Houses per floor, G = ground floor." : "Number of houses in each block or wing."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{isApartment ? "Block" : "Block / Wing"}</TableHead>
                  {isApartment && <TableHead>Floors</TableHead>}
                  <TableHead className="text-right">Houses</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {society.blocks.map((block, index) => (
                  <TableRow key={block.name || index}>
                    <TableCell className="font-medium">{block.name || "—"}</TableCell>
                    {isApartment && (
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {block.floors.map((floor) => `${floorLabel(floor.floorNumber)}: ${floor.totalHouses}`).join(" · ")}
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">{block.totalBlockHouses}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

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
