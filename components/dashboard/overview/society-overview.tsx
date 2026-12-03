import Link from "next/link"
import { BellIcon, Building2Icon, HomeIcon, IndianRupeeIcon, MessageSquareWarningIcon, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

// TODO: replace with live data for the signed-in user's society.
const STATS: { title: string; value: string; change: string; icon: LucideIcon }[] = [
  { title: "Total houses", value: "240", change: "212 occupied", icon: HomeIcon },
  { title: "Pending dues", value: "₹1,84,500", change: "38 houses pending", icon: IndianRupeeIcon },
  { title: "Open complaints", value: "12", change: "4 raised this week", icon: MessageSquareWarningIcon },
  { title: "Active notices", value: "3", change: "1 expires today", icon: BellIcon },
]

const RECENT_COMPLAINTS = [
  { title: "Lift not working", house: "A-302", raised: "25 Oct 2026", status: "Open" },
  { title: "Water leakage in parking", house: "B-001", raised: "24 Oct 2026", status: "In progress" },
  { title: "Street light out near gate 2", house: "C-104", raised: "22 Oct 2026", status: "Open" },
  { title: "Garbage not collected", house: "A-110", raised: "20 Oct 2026", status: "Resolved" },
]

const NOTICES = [
  { title: "Water supply shutdown", date: "28 Oct 2026" },
  { title: "Diwali celebration in clubhouse", date: "1 Nov 2026" },
  { title: "Annual general meeting", date: "15 Nov 2026" },
]

const STATUS_VARIANT: Record<string, "secondary" | "outline" | "destructive"> = {
  Open: "destructive",
  "In progress": "outline",
  Resolved: "secondary",
}

/** `canManageSociety`: admins get a button to view and edit their society's details and structure. */
export function SocietyOverview({ canManageSociety = false }: { canManageSociety?: boolean }) {
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Overview</h2>
          <p className="text-sm text-muted-foreground">What&apos;s happening in your society.</p>
        </div>
        {canManageSociety && (
          <Link href="/society" className={buttonVariants({ variant: "outline" })}>
            <Building2Icon />
            Society details
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map((stat) => (
          <Card key={stat.title}>
            <CardHeader>
              <CardDescription className="flex items-center justify-between">
                {stat.title}
                <stat.icon className="size-4" />
              </CardDescription>
              <CardTitle className="text-3xl font-semibold tabular-nums">{stat.value}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">{stat.change}</CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent complaints</CardTitle>
            <CardDescription>Latest issues raised by residents.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Complaint</TableHead>
                  <TableHead>House</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Raised</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {RECENT_COMPLAINTS.map((complaint) => (
                  <TableRow key={complaint.title}>
                    <TableCell className="font-medium">{complaint.title}</TableCell>
                    <TableCell>{complaint.house}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[complaint.status]}>{complaint.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{complaint.raised}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming notices</CardTitle>
            <CardDescription>Shared with all residents.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Notice</TableHead>
                  <TableHead className="text-right">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {NOTICES.map((notice) => (
                  <TableRow key={notice.title}>
                    <TableCell className="font-medium">{notice.title}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{notice.date}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
