import { Building2Icon, HomeIcon, ShieldCheckIcon, UsersIcon, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

// TODO: replace with live data from the API.
const STATS: { title: string; value: string; change: string; icon: LucideIcon }[] = [
  { title: "Total societies", value: "24", change: "+3 this month", icon: Building2Icon },
  { title: "Active societies", value: "21", change: "87.5% of total", icon: ShieldCheckIcon },
  { title: "Total houses", value: "3,482", change: "+214 this month", icon: HomeIcon },
  { title: "Registered residents", value: "8,915", change: "+612 this month", icon: UsersIcon },
]

const RECENT_SOCIETIES = [
  { name: "Green Valley Residency", city: "Pune", houses: 240, admin: "Rahul Sharma", active: true, onboarded: "22 Oct 2026" },
  { name: "Sunrise Heights", city: "Ahmedabad", houses: 180, admin: "Priya Patel", active: true, onboarded: "18 Oct 2026" },
  { name: "Lakeview Apartments", city: "Bengaluru", houses: 96, admin: "Arjun Rao", active: true, onboarded: "11 Oct 2026" },
  { name: "Palm Grove CHS", city: "Mumbai", houses: 152, admin: "Sneha Iyer", active: false, onboarded: "02 Oct 2026" },
  { name: "Silver Oak Enclave", city: "Hyderabad", houses: 310, admin: "Vikram Reddy", active: true, onboarded: "27 Sep 2026" },
]

const TOP_CITIES = [
  { city: "Pune", societies: 6 },
  { city: "Mumbai", societies: 5 },
  { city: "Bengaluru", societies: 4 },
  { city: "Ahmedabad", societies: 4 },
  { city: "Hyderabad", societies: 3 },
]

export function SuperAdminOverview() {
  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Overview</h2>
        <p className="text-sm text-muted-foreground">A snapshot of every society on the platform.</p>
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
            <CardTitle>Recently onboarded</CardTitle>
            <CardDescription>The latest societies added to SocietyHub.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Society</TableHead>
                  <TableHead>Admin</TableHead>
                  <TableHead className="text-right">Houses</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Onboarded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {RECENT_SOCIETIES.map((society) => (
                  <TableRow key={society.name}>
                    <TableCell>
                      <div className="font-medium">{society.name}</div>
                      <div className="text-xs text-muted-foreground">{society.city}</div>
                    </TableCell>
                    <TableCell>{society.admin}</TableCell>
                    <TableCell className="text-right tabular-nums">{society.houses}</TableCell>
                    <TableCell>
                      <Badge variant={society.active ? "secondary" : "outline"}>
                        {society.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{society.onboarded}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top cities</CardTitle>
            <CardDescription>Where most societies are onboarded.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>City</TableHead>
                  <TableHead className="text-right">Societies</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {TOP_CITIES.map((row) => (
                  <TableRow key={row.city}>
                    <TableCell className="font-medium">{row.city}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.societies}</TableCell>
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
