import { DateTime } from "@/components/shared/date-time"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getStateLabel } from "@/lib/constants/app"
import { SOCIETY_TYPE_LABELS, SocietyType } from "@/lib/constants/society"
import type { getSociety } from "@/lib/society"

type SocietyDocument = NonNullable<Awaited<ReturnType<typeof getSociety>>>

const floorLabel = (floorNumber: number) => (floorNumber === 0 ? "G" : String(floorNumber))

/** Type, registration, houses, address and contact of a society (read-only). */
export function SocietyInfoCard({ society }: { society: SocietyDocument }) {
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
  )
}

/** The society's blocks with floors (apartments) and houses per block (read-only). */
export function SocietyBlocksCard({ society }: { society: SocietyDocument }) {
  const isApartment = society.type !== SocietyType.RowHouse
  return (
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
  )
}
