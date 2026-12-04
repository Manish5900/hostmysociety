import { HouseDetailsCard } from "@/components/settings/house-details-card"
import { ChangePasswordDialog } from "@/components/shared/change-password-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { requireUser } from "@/lib/auth/guards"
import { actsDirectly, canRequestHouse } from "@/lib/constants/requests"
import { USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"

export default async function SettingsPage() {
  const user = await requireUser()

  const details = [
    { label: "First name", value: user.firstName },
    { label: "Last name", value: user.lastName },
    { label: "Email", value: user.email },
  ]

  return (
    <>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Settings</h2>
        <p className="text-sm text-muted-foreground">Manage your account and security.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your account details.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar className="size-14">
              <AvatarFallback className="text-lg">
                {`${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <p className="font-medium">{user.fullName}</p>
              <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
            </div>
          </div>
          <Separator />
          <dl className="grid gap-4 sm:grid-cols-3">
            {details.map((item) => (
              <div key={item.label} className="space-y-1">
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                <dd className="text-sm font-medium break-all">{item.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {canRequestHouse(user.role) && <HouseDetailsCard
          linkedToSociety={!!user.society}
          applyDirectly={actsDirectly(user.role)}
          canSetOccupancy={[UserRole.Owner, UserRole.Admin, UserRole.CommitteeMember].includes(user.role)}
          owner={user.role === UserRole.Owner ? { id: user._id.toString(), fullName: user.fullName } : undefined}
        />}

      <Card>
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>Keep your account secure by using a strong password.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordDialog />
        </CardContent>
      </Card>
    </>
  )
}
