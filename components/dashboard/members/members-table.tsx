"use client"

import { useEffect, useState } from "react"
import { HomeIcon, Loader2Icon, MailIcon, RepeatIcon, SearchIcon, UserMinusIcon, UserPlusIcon, UsersIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { InviteMemberDialog, type OwnerHouse } from "@/components/dashboard/members/invite-member-dialog"
import { ChangeMemberDialog, RemoveMemberDialog } from "@/components/dashboard/members/member-change-dialogs"
import { AdminStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { DataTable, type DataTableColumn } from "@/components/shared/data-table"
import { DateTime } from "@/components/shared/date-time"
import { OccupancyDialog } from "@/components/shared/occupancy-dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useMembers, useResendMemberInvitation } from "@/hooks/api/useMembers"
import { ApiClientError } from "@/lib/api-client"
import { ADMIN_STATUS, SOCIETY_STATUS, type SocietyStatus } from "@/lib/constants/config"
import { formatHouse, OCCUPANCY_LABELS } from "@/lib/constants/requests"
import { MEMBER_ROLES, USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"
import type { MemberListItem } from "@/lib/services/member.service"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 10

// Same soft tinted icon buttons as the society admins card.
const actionButton = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "size-8 cursor-pointer rounded-md bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary disabled:cursor-not-allowed",
  "[&_svg:not([class*='size-'])]:size-4"
)

export type MembersSociety = {
  id: string
  name: string
  status: SocietyStatus
  blocks: string[]
  /** How many more admins the society may get (from its `adminAllowed`). */
  adminSlotsLeft: number
}

type MembersTableProps = {
  /** Societies the user can manage: all of them for the super admin, otherwise their own. */
  societies: MembersSociety[]
  /** Roles the signed-in user may invite. */
  invitableRoles: readonly UserRole[]
  /** Set for owners: they only see and invite tenants of this house. */
  ownerHouse?: OwnerHouse
  /** Roles whose members can be removed or changed from here (owner/tenant). */
  changeableRoles: readonly UserRole[]
  /** Committee members and owners: invites, removals and changes go to Requests for approval. */
  needsApproval: boolean
}

/** Members of a society with search, role filter, invite and resend invitation. */
export function MembersTable({ societies, invitableRoles, ownerHouse, changeableRoles, needsApproval }: MembersTableProps) {
  const [removing, setRemoving] = useState<MemberListItem>()
  const [changing, setChanging] = useState<MemberListItem>()
  const [occupancyOf, setOccupancyOf] = useState<MemberListItem>()
  // Bumped on every open so the change form starts blank.
  const [changeKey, setChangeKey] = useState(0)
  const [societyId, setSocietyId] = useState(societies[0]?.id ?? "")
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [role, setRole] = useState("")
  const [page, setPage] = useState(1)
  const [inviteOpen, setInviteOpen] = useState(false)
  // Bumped on every open so the invite form remounts blank.
  const [inviteKey, setInviteKey] = useState(0)
  const [resending, setResending] = useState<MemberListItem>()

  const society = societies.find((item) => item.id === societyId)
  // Members can only be invited to active (or invited) societies.
  const invitableSocieties = societies.filter((item) => item.status !== SOCIETY_STATUS.INACTIVE)
  const canInvite = invitableSocieties.length > 0
  const canResendHere = society?.status !== SOCIETY_STATUS.INACTIVE

  // Debounce typing so we don't hit the API on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const { members, totalPages, isLoading, isValidating, error, mutate } = useMembers(society ? society.id : null, {
    q: query,
    role,
    page,
    limit: PAGE_SIZE,
  })
  const { resendInvitation, isResending } = useResendMemberInvitation(societyId)

  async function confirmResend() {
    if (!resending) return
    try {
      const { message } = await resendInvitation(resending.id)
      toast.success(message)
      setResending(undefined)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Something went wrong")
    }
  }

  const columns: DataTableColumn<MemberListItem>[] = [
    {
      id: "name",
      header: "Name",
      cell: (member) => (
        <>
          <div className="font-medium">{member.fullName}</div>
          <div className="text-xs text-muted-foreground">{member.email}</div>
        </>
      ),
    },
    {
      id: "role",
      header: "Role",
      cell: (member) => <Badge variant="outline">{USER_ROLE_LABELS[member.role]}</Badge>,
    },
    {
      id: "house",
      header: "House",
      className: "tabular-nums",
      cell: (member) => (
        <>
          <div>{formatHouse(member.block, member.houseNumber) || "—"}</div>
          {member.role === UserRole.Owner && member.occupancy && (
            <div className="text-xs text-muted-foreground">{OCCUPANCY_LABELS[member.occupancy]}</div>
          )}
        </>
      ),
    },
    { id: "status", header: "Status", cell: (member) => <AdminStatusBadge status={member.status} /> },
    {
      id: "invited",
      header: "Added",
      cell: (member) => <DateTime value={member.createdAt} />,
    },
    {
      id: "actions",
      header: "Actions",
      align: "center",
      cell: (member) => {
        const canResend =
          canResendHere &&
          invitableRoles.includes(member.role) &&
          (member.status === ADMIN_STATUS.PENDING || member.status === ADMIN_STATUS.EMAIL_FAILED)
        const canChange = canResendHere && changeableRoles.includes(member.role) && member.status !== ADMIN_STATUS.INACTIVE
        return (
          <div className="flex justify-center gap-1.5">
            {canChange && member.role === UserRole.Owner && member.houseNumber && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      aria-label={`Change occupancy of ${member.fullName}'s house`}
                      className={actionButton}
                      onClick={() => {
                        setChangeKey((key) => key + 1)
                        setOccupancyOf(member)
                      }}
                    />
                  }
                >
                  <HomeIcon />
                </TooltipTrigger>
                <TooltipContent>Change occupancy</TooltipContent>
              </Tooltip>
            )}
            {canChange && (
              <>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-label={`Change ${member.fullName}`}
                        className={actionButton}
                        onClick={() => {
                          setChangeKey((key) => key + 1)
                          setChanging(member)
                        }}
                      />
                    }
                  >
                    <RepeatIcon />
                  </TooltipTrigger>
                  <TooltipContent>Change {USER_ROLE_LABELS[member.role].toLowerCase()}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-label={`Remove ${member.fullName}`}
                        className={cn(actionButton, "bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive")}
                        onClick={() => setRemoving(member)}
                      />
                    }
                  >
                    <UserMinusIcon />
                  </TooltipTrigger>
                  <TooltipContent>Remove {USER_ROLE_LABELS[member.role].toLowerCase()}</TooltipContent>
                </Tooltip>
              </>
            )}
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-label={`Resend invitation to ${member.fullName}`}
                    className={actionButton}
                    disabled={!canResend}
                    onClick={() => setResending(member)}
                  />
                }
              >
                <MailIcon />
              </TooltipTrigger>
              <TooltipContent>
                {canResend ? "Resend invitation" : "Only for invited members who haven't signed in yet"}
              </TooltipContent>
            </Tooltip>
          </div>
        )
      },
    },
  ]

  if (!society) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          You aren&apos;t linked to a society yet, so there are no members to show.
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 p-4 pt-0 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {societies.length > 1 && (
              <NativeSelect
                className="h-9 sm:w-56"
                aria-label="Society"
                value={societyId}
                onChange={(event) => {
                  setSocietyId(event.target.value)
                  setPage(1)
                }}
              >
                {societies.map((item) => (
                  <NativeSelectOption key={item.id} value={item.id}>
                    {item.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <InputGroup className="sm:max-w-xs">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Search name, email or house"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search members"
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setSearch("")}>
                    <XIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
            {!ownerHouse && (
              <NativeSelect
                className="sm:w-44"
                aria-label="Filter by role"
                value={role}
                onChange={(event) => {
                  setRole(event.target.value)
                  setPage(1)
                }}
              >
                <NativeSelectOption value="">All roles</NativeSelectOption>
                {MEMBER_ROLES.map((value) => (
                  <NativeSelectOption key={value} value={value}>
                    {USER_ROLE_LABELS[value]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger render={<span className="inline-flex" />}>
              <Button className="cursor-pointer" disabled={!canInvite} onClick={() => {
                  setInviteKey((key) => key + 1)
                  setInviteOpen(true)
                }}>
                <UserPlusIcon />
                {ownerHouse ? "Invite tenant" : "Invite member"}
              </Button>
            </TooltipTrigger>
            {!canInvite && <TooltipContent>{societies.length > 1 ? "No active society" : "This society is inactive"}</TooltipContent>}
          </Tooltip>
        </div>

        <DataTable
          columns={columns}
          data={members}
          getRowId={(member) => member.id}
          className={isValidating && !isLoading ? "opacity-60 transition-opacity" : undefined}
          isLoading={isLoading}
          error={
            error && (
              <>
                Couldn&apos;t load members.{" "}
                <Button variant="link" className="h-auto p-0" onClick={() => mutate()}>
                  Try again
                </Button>
              </>
            )
          }
          empty={{
            icon: <UsersIcon />,
            title: ownerHouse ? "No tenants yet" : "No members found",
            description: query
              ? `Nothing matches “${query}”. Try a different search.`
              : ownerHouse
                ? "Tenants you invite to your house will appear here."
                : "Invited members will appear here.",
          }}
          pagination={members && { page, totalPages, onPageChange: setPage, className: "px-5 pb-5" }}
        />
      </CardContent>

      <InviteMemberDialog
        key={inviteKey}
        societies={invitableSocieties}
        defaultSocietyId={societyId}
        roles={invitableRoles}
        ownerHouse={ownerHouse}
        needsApproval={needsApproval}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />

      <RemoveMemberDialog
        key={removing?.id}
        member={removing}
        needsApproval={needsApproval}
        onOpenChange={(open) => !open && setRemoving(undefined)}
      />
      {occupancyOf && (
        <OccupancyDialog
          key={`occupancy-${changeKey}`}
          current={occupancyOf.occupancy}
          owner={{
            id: occupancyOf.id,
            fullName: occupancyOf.fullName,
            house: formatHouse(occupancyOf.block, occupancyOf.houseNumber),
          }}
          needsApproval={needsApproval}
          open={!!occupancyOf}
          onOpenChange={(open) => !open && setOccupancyOf(undefined)}
        />
      )}
      <ChangeMemberDialog
        key={changeKey}
        member={changing}
        needsApproval={needsApproval}
        onOpenChange={(open) => !open && setChanging(undefined)}
      />

      <AlertDialog open={!!resending} onOpenChange={(open) => !isResending && !open && setResending(undefined)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Resend invitation to {resending?.fullName}?</AlertDialogTitle>
            <AlertDialogDescription>
              A new password is emailed to {resending?.email}. The previously sent password stops working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={isResending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction className="cursor-pointer" disabled={isResending} onClick={confirmResend}>
              {isResending && <Loader2Icon className="animate-spin" />}
              Resend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
