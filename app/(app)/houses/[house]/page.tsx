import Link from "next/link"
import { notFound } from "next/navigation"
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  HomeIcon,
  InboxIcon,
  IndianRupeeIcon,
  KeyRoundIcon,
  MessageSquareWarningIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"
import { ComplaintStatusBadge } from "@/components/dashboard/complaints/complaint-meta"
import { HouseMemberActions } from "@/components/dashboard/houses/house-member-actions"
import { DateTime } from "@/components/shared/date-time"
import { RequestStatusBadge } from "@/components/shared/request-status-badge"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireUser } from "@/lib/auth/guards"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { actsDirectly, OCCUPANCY_LABELS, REQUEST_TYPE_LABELS } from "@/lib/constants/requests"
import { STAFF_ROLES, USER_ROLE_LABELS } from "@/lib/constants/roles"
import { formatDate } from "@/lib/format"
import { listHouseComplaints } from "@/lib/complaints"
import { COMPLAINT_CATEGORY_LABELS } from "@/lib/constants/complaints"
import { getHouseDetail, type HouseHistoryEntry } from "@/lib/house-registry"
import { resolveHousesSociety } from "@/lib/house-pages"
import { parseHouseKey } from "@/lib/houses"
import { floorLabel } from "@/lib/society-structure"

/** Everything about one house: owner, tenants, their history, requests; complaints and payments to come. */
export default async function HouseDetailPage({ params, searchParams }: PageProps<"/houses/[house]">) {
  const user = await requireUser(STAFF_ROLES)
  const [{ house: slug }, { society: requested }] = await Promise.all([params, searchParams])
  const { society, societies } = await resolveHousesSociety(user, requested)
  if (!society) notFound()
  const detail = await getHouseDetail(society, parseHouseKey(decodeURIComponent(slug)))
  if (!detail) notFound()

  const { house, ownerHistory, tenancies, occupancyHistory, requests } = detail
  const complaints = await listHouseComplaints(society._id, house)
  const backHref = societies ? `/houses?society=${society._id.toString()}` : "/houses"
  const where = [house.block ? `Block ${house.block}` : "", floorLabel(house.floor)].filter(Boolean).join(" · ")

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-2">
        <Link href={backHref} aria-label="Back to houses" className={buttonVariants({ variant: "ghost", size: "icon" })}>
          <ArrowLeftIcon />
        </Link>
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            House {house.label}
            {house.owner?.occupancy && <Badge variant="secondary">{OCCUPANCY_LABELS[house.owner.occupancy]}</Badge>}
            {house.conflict && <Badge variant="destructive">More than one owner</Badge>}
          </h2>
          <p className="text-sm text-muted-foreground">
            {[where, society.name].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {society.status !== SOCIETY_STATUS.INACTIVE && (
        <HouseMemberActions
          societyId={society._id.toString()}
          house={{ block: house.block, houseNumber: house.houseNumber, label: house.label }}
          owner={house.owner && { id: house.owner.id, fullName: house.owner.fullName, role: house.owner.role }}
          tenants={house.tenants.map((tenant) => ({ id: tenant.id, fullName: tenant.fullName }))}
          needsApproval={!actsDirectly(user.role)}
        />
      )}
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HomeIcon className="size-4" />
              Owner
            </CardTitle>
          </CardHeader>
          <CardContent>
            {house.owner ? (
              <dl className="grid gap-3 sm:grid-cols-2">
                <Detail label="Name" value={house.owner.fullName} />
                <Detail label="Email" value={house.owner.email} />
                <Detail label="Role" value={USER_ROLE_LABELS[house.owner.role]} />
                <Detail label="Occupancy" value={house.owner.occupancy ? OCCUPANCY_LABELS[house.owner.occupancy] : "Not set"} />
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">No owner linked to this house.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRoundIcon className="size-4" />
              {house.tenants.length > 1 ? "Tenants" : "Tenant"}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {house.tenants.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tenant lives here now.</p>
            ) : (
              house.tenants.map((tenant) => (
                <div key={tenant.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <UserRoundIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="font-medium">{tenant.fullName}</span>
                  <span className="break-all text-muted-foreground">{tenant.email}</span>
                  {tenant.rentedFrom && <span className="text-muted-foreground">· since {formatDate(tenant.rentedFrom)}</span>}
                  {tenant.invited && <RequestStatusBadge status="pending" label="Invited" />}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <Timeline
          title="Owner history"
          description="Owners added, ownership transfers (with the legal transfer date) and removals."
          icon={HomeIcon}
          entries={ownerHistory}
          empty="No ownership changes recorded."
        />
        <Timeline
          title="Occupancy history"
          description="Changes between owner-occupied, rented and vacant."
          icon={CalendarClockIcon}
          entries={occupancyHistory}
          empty="No occupancy changes recorded."
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRoundIcon className="size-4" />
            Tenancies
          </CardTitle>
          <CardDescription>Every tenant of this house, from when to when.</CardDescription>
        </CardHeader>
        <CardContent>
          {tenancies.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tenants recorded.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenancies.map((tenancy, index) => (
                  <TableRow key={`${tenancy.email}-${index}`}>
                    <TableCell>
                      <div className="font-medium">{tenancy.name}</div>
                      <div className="text-xs text-muted-foreground">{tenancy.email}</div>
                    </TableCell>
                    <TableCell>{tenancy.from ? formatDate(tenancy.from) : "—"}</TableCell>
                    <TableCell>
                      {tenancy.current ? (
                        <Badge variant="secondary">Current</Badge>
                      ) : tenancy.to ? (
                        formatDate(tenancy.to)
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <InboxIcon className="size-4" />
            Requests
          </CardTitle>
          <CardDescription>Every request about this house, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No requests for this house.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Request</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>Requested by</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Requested</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell>
                      <Badge variant="outline">{REQUEST_TYPE_LABELS[request.type]}</Badge>
                    </TableCell>
                    <TableCell className="min-w-48 whitespace-normal">{request.summary || "—"}</TableCell>
                    <TableCell>{request.requestedBy}</TableCell>
                    <TableCell>
                      <RequestStatusBadge status={request.status} />
                    </TableCell>
                    <TableCell>
                      <DateTime value={request.createdAt} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquareWarningIcon className="size-4" />
              Complaints
            </CardTitle>
            <CardDescription>Complaints raised about this house, newest first.</CardDescription>
          </CardHeader>
          <CardContent>
            {complaints.length === 0 ? (
              <p className="text-sm text-muted-foreground">No complaints for this house.</p>
            ) : (
              <ul className="grid gap-3">
                {complaints.map((complaint) => (
                  <li key={complaint.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{complaint.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {COMPLAINT_CATEGORY_LABELS[complaint.category]} · {complaint.raisedBy} · {formatDate(complaint.createdAt)}
                      </p>
                    </div>
                    <ComplaintStatusBadge status={complaint.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <ComingSoon icon={IndianRupeeIcon} title="Payments" description="Maintenance bills and payments for this house will show here." />
      </div>
    </>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium break-words">{value}</dd>
    </div>
  )
}

function Timeline({
  title,
  description,
  icon: Icon,
  entries,
  empty,
}: {
  title: string
  description: string
  icon: LucideIcon
  entries: HouseHistoryEntry[]
  empty: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ol className="relative grid gap-4 border-l pl-4">
            {entries.map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="relative">
                <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary" />
                <p className="text-sm font-medium">{entry.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(entry.at)}
                  {entry.detail && ` · ${entry.detail}`}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

function ComingSoon({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Empty className="py-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Icon />
            </EmptyMedia>
            <EmptyTitle>Coming soon</EmptyTitle>
            <EmptyDescription>{description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CardContent>
    </Card>
  )
}
