import Link from "next/link"
import type { Metadata } from "next"
import { Building2Icon, HomeIcon, InboxIcon, KeyRoundIcon, type LucideIcon } from "lucide-react"
import type { MembersSociety } from "@/components/dashboard/members/members-table"
import { MembersTable } from "@/components/dashboard/members/members-table"
import { DateTime } from "@/components/shared/date-time"
import { ChangeOwnerPendingBadge, RequestStatusBadge, SoldOutBadge } from "@/components/shared/request-status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireUser } from "@/lib/auth/guards"
import { formatDate } from "@/lib/format"
import type { SocietyStatus } from "@/lib/constants/config"
import {
  formatHouse,
  OCCUPANCY_LABELS,
  REQUEST_STATUS,
  REQUEST_TYPE,
  REQUEST_TYPE_LABELS,
  type RequestStatus,
  type RequestType,
} from "@/lib/constants/requests"
import { RESIDENT_ROLES, USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"
import { anyHouseFilter, findHouse, houseKey, requestHouses, sameHouse, type MemberHouse } from "@/lib/houses"
import { connectDB } from "@/lib/db"
import { adminSlotsLeft } from "@/lib/society-admin"
import { Request } from "@/models/request"
import { Society } from "@/models/society"
import { toMemberHouses, User } from "@/models/user"

export const metadata: Metadata = { title: "Home — SocietyHub" }

const RECENT_REQUESTS = 5

type Stat = { title: string; value: string; hint: string; icon: LucideIcon }

/** Owners, tenants, security and others: their own house, people and requests only. */
export default async function HomePage() {
  const user = await requireUser(RESIDENT_ROLES)
  const isOwner = user.role === UserRole.Owner
  const isTenant = user.role === UserRole.Tenant
  const houses = toMemberHouses(user.houses)
  const soldHouses = isOwner ? user.soldHouses : []
  const houseList = houses.map((house) => formatHouse(house.block, house.houseNumber)).join(", ")

  await connectDB()
  const mine = { $or: [{ requestedBy: user._id }, { user: user._id }] }
  // Owners see their houses' tenants; tenants see who owns the houses they rent.
  const otherRole = isOwner ? UserRole.Tenant : isTenant ? UserRole.Owner : null
  const [society, requests, pendingCount, people, pendingSales] = await Promise.all([
    user.society ? Society.findById(user.society).select("name status blocks adminAllowed") : null,
    Request.find(mine).sort({ createdAt: -1 }).limit(RECENT_REQUESTS),
    Request.countDocuments({ ...mine, status: REQUEST_STATUS.PENDING }),
    otherRole && houses.length
      ? User.find({ society: user.society, role: otherRole, isActive: true, ...anyHouseFilter(houses) })
          .select("firstName lastName email houses")
          .sort({ firstName: 1 })
      : [],
    // Owners: houses with a change of owner waiting for approval.
    isOwner
      ? Request.find({ user: user._id, type: REQUEST_TYPE.CHANGE_OWNER, status: REQUEST_STATUS.PENDING }).select("block houseNumber")
      : [],
  ])
  const peopleOf = (house: MemberHouse) => people.filter((person) => findHouse(person.houses, house))
  const tenantCount = isOwner ? people.length : 0

  const stats: Stat[] = [
    {
      title: houses.length > 1 ? "My houses" : "My house",
      value: houses.length > 1 ? String(houses.length) : houseList || "Not set",
      hint: houses.length > 1 ? houseList : houses.length ? "Verified" : "Add it in Settings",
      icon: HomeIcon,
    },
  ]
  if (isOwner) {
    stats.push({
      title: "Tenants",
      value: String(tenantCount),
      hint: houses.length > 1 ? "Across your houses" : "In your house",
      icon: KeyRoundIcon,
    })
  }
  stats.push(
    {
      title: "Pending requests",
      value: String(pendingCount),
      hint: pendingCount ? "Waiting for approval" : "Nothing waiting",
      icon: InboxIcon,
    },
    {
      title: "Society",
      value: society?.name ?? "Not linked",
      hint: USER_ROLE_LABELS[user.role],
      icon: Building2Icon,
    }
  )

  // Owners manage their tenants here (the Members page is for admins and committee).
  const tenantSociety: MembersSociety | null =
    isOwner && society
      ? {
          id: society._id.toString(),
          name: society.name,
          status: society.status as SocietyStatus,
          blocks: society.blocks.map((block) => block.name).filter((name): name is string => !!name),
          adminSlotsLeft: await adminSlotsLeft(society),
        }
      : null

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Hi, {user.firstName}</h2>
          <p className="text-sm text-muted-foreground">
            {society ? `Your home at ${society.name}.` : "You aren't linked to a society yet."}
          </p>
        </div>
        <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
      </div>

      {!houses.length && society && (
        <Alert>
          <HomeIcon />
          <AlertTitle>Add your house details</AlertTitle>
          <AlertDescription>
            Your block and house number aren&apos;t verified yet.{" "}
            <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
              Add them in Settings
            </Link>
            {isOwner ? " to add tenants." : "."}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.title}>
            <CardHeader>
              <CardDescription className="flex items-center justify-between">
                {stat.title}
                <stat.icon className="size-4" />
              </CardDescription>
              <CardTitle className="truncate text-2xl font-semibold tabular-nums">{stat.value}</CardTitle>
            </CardHeader>
            <CardContent className="truncate text-xs text-muted-foreground">{stat.hint}</CardContent>
          </Card>
        ))}
      </div>

      {houses.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{houses.length > 1 ? "My houses" : "My house"}</CardTitle>
            <CardDescription>
              {isOwner
                ? "Who lives in each of your houses."
                : isTenant
                  ? "The houses you rent and who owns them."
                  : "Your verified houses."}{" "}
              Add or change houses in{" "}
              <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
                Settings
              </Link>
              .
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>House</TableHead>
                  {isOwner && <TableHead>Occupancy</TableHead>}
                  {otherRole && <TableHead>{isOwner ? "Tenants" : "Owner"}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {houses.map((house) => {
                  const others = peopleOf(house)
                  return (
                    <TableRow key={houseKey(house)}>
                      <TableCell className="font-medium tabular-nums">
                        <div className="flex flex-wrap items-center gap-2">
                          {formatHouse(house.block, house.houseNumber)}
                          {pendingSales.some((sale) => sameHouse(sale, house)) && <ChangeOwnerPendingBadge />}
                        </div>
                      </TableCell>
                      {isOwner && (
                        <TableCell>{house.occupancy ? OCCUPANCY_LABELS[house.occupancy] : "Not set"}</TableCell>
                      )}
                      {otherRole && (
                        <TableCell>
                          {others.length === 0 ? (
                            <span className="text-muted-foreground">{isOwner ? "No tenants" : "No owner on record"}</span>
                          ) : (
                            others.map((person) => (
                              <div key={person._id.toString()}>
                                <span>{person.fullName}</span>
                                <span className="text-xs text-muted-foreground"> · {person.email}</span>
                              </div>
                            ))
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
                {/* Sold through Change owner: kept for reference only. */}
                {soldHouses.map((sold) => (
                  <TableRow key={`sold-${houseKey(sold)}`} className="text-muted-foreground">
                    <TableCell className="tabular-nums">
                      <div className="flex items-center gap-2">
                        {formatHouse(sold.block, sold.houseNumber)}
                        <SoldOutBadge />
                      </div>
                    </TableCell>
                    {isOwner && <TableCell>—</TableCell>}
                    {otherRole && (
                      <TableCell>
                        {sold.soldTo ? `Sold to ${sold.soldTo}` : "Sold"}
                        {sold.transferredOn && ` · transferred on ${formatDate(sold.transferredOn)}`}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tenantSociety && houses.length > 0 && (
        <div className="grid gap-3">
          <div>
            <h3 className="text-lg font-semibold tracking-tight">My tenants</h3>
            <p className="text-sm text-muted-foreground">
              Add, change or remove the tenants of {houses.length > 1 ? "your houses" : houseList}. Each change is approved
              by the admin or committee.
            </p>
          </div>
          <MembersTable
            societies={[tenantSociety]}
            invitableRoles={[UserRole.Tenant]}
            ownerHouses={houses.map((house) => ({ block: house.block ?? "", houseNumber: house.houseNumber }))}
            changeableRoles={[UserRole.Tenant]}
            needsApproval
          />
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>My recent requests</CardTitle>
          <CardDescription>House details, tenants and other changes you asked for.</CardDescription>
          <CardAction>
            <Link href="/requests" className={buttonVariants({ variant: "outline", size: "sm" })}>
              View all
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No requests yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Request</TableHead>
                  <TableHead>House</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Raised</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => {
                  const person = request.person?.firstName
                    ? `${request.person.firstName} ${request.person.lastName ?? ""}`.trim()
                    : null
                  return (
                    <TableRow key={request._id.toString()}>
                      <TableCell>
                        <div className="font-medium">{REQUEST_TYPE_LABELS[request.type as RequestType]}</div>
                        {person && <div className="text-xs text-muted-foreground">{person}</div>}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {requestHouses(request)
                          .map((house) => formatHouse(house.block, house.houseNumber))
                          .join(", ") || "—"}
                      </TableCell>
                      <TableCell>
                        <RequestStatusBadge status={request.status as RequestStatus} />
                      </TableCell>
                      <TableCell>
                        <DateTime value={(request.get("createdAt") as Date).toISOString()} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  )
}
