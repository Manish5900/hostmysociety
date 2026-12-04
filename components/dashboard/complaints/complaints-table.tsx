"use client"

import { useState } from "react"
import { EyeIcon, Loader2Icon, MessageSquarePlusIcon, MessageSquareWarningIcon, PencilIcon, RotateCcwIcon, UndoIcon } from "lucide-react"
import { toast } from "sonner"
import {
  COMPLAINT_CATEGORY_ICONS,
  ComplaintPriorityBadge,
  ComplaintStatusBadge,
} from "@/components/dashboard/complaints/complaint-meta"
import { RaiseComplaintDialog } from "@/components/dashboard/complaints/raise-complaint-dialog"
import { DataTable, type DataTableColumn } from "@/components/shared/data-table"
import { DateTime } from "@/components/shared/date-time"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useComplaints, useUpdateComplaint } from "@/hooks/api/useComplaints"
import { ApiClientError } from "@/lib/api-client"
import {
  COMPLAINT_CATEGORY,
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_LOG_ACTION,
  COMPLAINT_STATUS,
  COMPLAINT_STATUS_LABELS,
  type ComplaintStatus,
} from "@/lib/constants/complaints"
import { actorLabel, formatHouse } from "@/lib/constants/requests"
import { USER_ROLE_LABELS } from "@/lib/constants/roles"
import { formatDateTime } from "@/lib/format"
import type { HouseRef } from "@/lib/houses"
import type { ComplaintRow } from "@/lib/services/complaint.service"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 10

const iconButton = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "size-8 cursor-pointer rounded-md bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary dark:bg-primary/20 dark:text-brand-900",
  "[&_svg:not([class*='size-'])]:size-4"
)

type ComplaintsTableProps = {
  /** Super admin, admin, committee: see every complaint of the society and update statuses. */
  isManager: boolean
  /** Super admin only: filter by society. */
  societies?: { id: string; name: string }[]
  /** Members of a society can raise complaints (about their houses or common areas). */
  canRaise: boolean
  houses: readonly HouseRef[]
}

/** Complaints list with filters, raise, update status (staff), withdraw / reopen (raiser) and details with history. */
export function ComplaintsTable({ isManager, societies, canRaise, houses }: ComplaintsTableProps) {
  const [status, setStatus] = useState("")
  const [category, setCategory] = useState("")
  const [societyId, setSocietyId] = useState("")
  const [page, setPage] = useState(1)
  const [raiseOpen, setRaiseOpen] = useState(false)
  const [raiseKey, setRaiseKey] = useState(0)
  const [viewing, setViewing] = useState<ComplaintRow>()
  const [updating, setUpdating] = useState<{ complaint: ComplaintRow; action: "status" | "withdraw" | "reopen" }>()

  const { complaints, totalPages, isLoading, isValidating, error, mutate } = useComplaints({
    status,
    category,
    societyId,
    page,
    limit: PAGE_SIZE,
  })

  const columns: DataTableColumn<ComplaintRow>[] = [
    {
      id: "complaint",
      header: "Complaint",
      cell: (complaint) => {
        const Icon = COMPLAINT_CATEGORY_ICONS[complaint.category]
        return (
          <div className="flex min-w-56 items-start gap-2.5">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="font-medium">{complaint.title}</div>
              <div className="text-xs text-muted-foreground">
                {COMPLAINT_CATEGORY_LABELS[complaint.category]} ·{" "}
                {complaint.houseNumber ? `House ${formatHouse(complaint.block, complaint.houseNumber)}` : "Common area"}
              </div>
            </div>
          </div>
        )
      },
    },
    ...(isManager
      ? [
          {
            id: "raisedBy",
            header: "Raised by",
            cell: (complaint: ComplaintRow) =>
              complaint.raisedBy ? (
                <>
                  <div>{complaint.raisedBy.fullName}</div>
                  <div className="text-xs text-muted-foreground">{USER_ROLE_LABELS[complaint.raisedBy.role]}</div>
                </>
              ) : (
                "—"
              ),
          },
        ]
      : []),
    ...(societies ? [{ id: "society", header: "Society", cell: (complaint: ComplaintRow) => complaint.society?.name ?? "—" }] : []),
    { id: "priority", header: "Priority", cell: (complaint) => <ComplaintPriorityBadge priority={complaint.priority} /> },
    { id: "status", header: "Status", cell: (complaint) => <ComplaintStatusBadge status={complaint.status} /> },
    { id: "raised", header: "Raised", cell: (complaint) => <DateTime value={complaint.createdAt} /> },
    {
      id: "actions",
      header: "Actions",
      align: "center",
      cell: (complaint) => (
        <div className="flex justify-center gap-1.5">
          {complaint.canUpdate && (
            <ActionButton label="Update status" onClick={() => setUpdating({ complaint, action: "status" })}>
              <PencilIcon />
            </ActionButton>
          )}
          {complaint.canWithdraw && (
            <ActionButton label="Withdraw" onClick={() => setUpdating({ complaint, action: "withdraw" })}>
              <UndoIcon />
            </ActionButton>
          )}
          {complaint.canReopen && (
            <ActionButton label="Reopen" onClick={() => setUpdating({ complaint, action: "reopen" })}>
              <RotateCcwIcon />
            </ActionButton>
          )}
          <ActionButton label="Details & history" onClick={() => setViewing(complaint)}>
            <EyeIcon />
          </ActionButton>
        </div>
      ),
    },
  ]

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 p-4 pt-0 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {societies && (
              <NativeSelect
                className="sm:w-56"
                aria-label="Society"
                value={societyId}
                onChange={(event) => {
                  setSocietyId(event.target.value)
                  setPage(1)
                }}
              >
                <NativeSelectOption value="">All societies</NativeSelectOption>
                {societies.map((society) => (
                  <NativeSelectOption key={society.id} value={society.id}>
                    {society.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <NativeSelect
              className="sm:w-56"
              aria-label="Topic"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value)
                setPage(1)
              }}
            >
              <NativeSelectOption value="">All topics</NativeSelectOption>
              {Object.values(COMPLAINT_CATEGORY).map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {COMPLAINT_CATEGORY_LABELS[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <NativeSelect
              className="sm:w-44"
              aria-label="Status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <NativeSelectOption value="">All statuses</NativeSelectOption>
              {Object.values(COMPLAINT_STATUS).map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {COMPLAINT_STATUS_LABELS[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {canRaise && (
            <Button
              className="cursor-pointer"
              onClick={() => {
                setRaiseKey((key) => key + 1)
                setRaiseOpen(true)
              }}
            >
              <MessageSquarePlusIcon />
              Raise complaint
            </Button>
          )}
        </div>

        <DataTable
          columns={columns}
          data={complaints}
          getRowId={(complaint) => complaint.id}
          className={isValidating && !isLoading ? "opacity-60 transition-opacity" : undefined}
          isLoading={isLoading}
          onRowClick={setViewing}
          error={
            error && (
              <>
                Couldn&apos;t load complaints.{" "}
                <Button variant="link" className="h-auto p-0" onClick={() => mutate()}>
                  Try again
                </Button>
              </>
            )
          }
          empty={{
            icon: <MessageSquareWarningIcon />,
            title: "No complaints",
            description: status || category ? "Nothing matches these filters." : isManager ? "No complaints raised yet." : "Complaints you raise will appear here.",
          }}
          pagination={complaints && { page, totalPages, onPageChange: setPage, className: "px-5 pb-5" }}
        />
      </CardContent>

      {canRaise && <RaiseComplaintDialog key={raiseKey} houses={houses} open={raiseOpen} onOpenChange={setRaiseOpen} />}
      {viewing && <ComplaintDetailsDialog complaint={viewing} onOpenChange={(open) => !open && setViewing(undefined)} />}
      {updating && (
        <UpdateComplaintDialog
          key={`${updating.complaint.id}-${updating.action}`}
          complaint={updating.complaint}
          action={updating.action}
          onOpenChange={(open) => !open && setUpdating(undefined)}
        />
      )}
    </Card>
  )
}

function ActionButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<button type="button" aria-label={label} className={iconButton} onClick={onClick} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const ACTION_TITLES = { status: "Update status", withdraw: "Withdraw complaint", reopen: "Reopen complaint" } as const

/** Staff: pick a status with a note. Raiser: withdraw (open) or reopen (resolved) with an optional note. */
function UpdateComplaintDialog({
  complaint,
  action,
  onOpenChange,
}: {
  complaint: ComplaintRow
  action: "status" | "withdraw" | "reopen"
  onOpenChange: (open: boolean) => void
}) {
  const { updateComplaint, isUpdating } = useUpdateComplaint()
  // Every status is listed (the current one disabled), so a mistake can be undone, e.g. back to Open.
  const [status, setStatus] = useState<ComplaintStatus | "">(
    complaint.status === COMPLAINT_STATUS.OPEN ? COMPLAINT_STATUS.IN_PROGRESS : ""
  )
  const [note, setNote] = useState("")

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    try {
      const { message } = await updateComplaint({
        complaintId: complaint.id,
        values: { action, status: action === "status" ? status || undefined : undefined, note: note.trim() },
      })
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Something went wrong")
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !isUpdating && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{ACTION_TITLES[action]}</DialogTitle>
            <DialogDescription>
              “{complaint.title}”.{" "}
              {action === "withdraw"
                ? "It's closed and the admin and committee stop working on it."
                : action === "reopen"
                  ? "It goes back to Open for the admin and committee."
                  : `Now ${COMPLAINT_STATUS_LABELS[complaint.status].toLowerCase()}. The person who raised it sees the new status and your note; every change stays in the history.`}
            </DialogDescription>
          </DialogHeader>
          {action === "status" && (
            <Field>
              <FieldLabel htmlFor="complaint-status">Status</FieldLabel>
              <NativeSelect
                id="complaint-status"
                className="w-full [&_select]:h-10"
                value={status}
                onChange={(event) => setStatus(event.target.value as ComplaintStatus)}
              >
                <NativeSelectOption value="" disabled>
                  Select a status
                </NativeSelectOption>
                {Object.values(COMPLAINT_STATUS).map((value) => (
                  <NativeSelectOption key={value} value={value} disabled={value === complaint.status}>
                    {COMPLAINT_STATUS_LABELS[value]}
                    {value === complaint.status ? " (current)" : ""}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="complaint-note">{action === "status" ? "Note" : "Note (optional)"}</FieldLabel>
            <Textarea
              id="complaint-note"
              maxLength={500}
              placeholder={
                action === "status" ? "e.g. Plumber visiting tomorrow at 10 AM" : action === "reopen" ? "e.g. Leak started again" : "e.g. Fixed on its own"
              }
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isUpdating} />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              variant={action === "withdraw" ? "destructive" : "default"}
              className="cursor-pointer"
              disabled={isUpdating || (action === "status" && !status)}
            >
              {isUpdating && <Loader2Icon className="animate-spin" />}
              {action === "status" ? "Update" : action === "withdraw" ? "Withdraw" : "Reopen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const LOG_TEXT = {
  [COMPLAINT_LOG_ACTION.CREATED]: "Raised",
  [COMPLAINT_LOG_ACTION.STATUS]: "Status changed",
  [COMPLAINT_LOG_ACTION.REOPENED]: "Reopened",
  [COMPLAINT_LOG_ACTION.WITHDRAWN]: "Withdrawn",
}

/** Full complaint with its log (who did what, when, with notes). */
function ComplaintDetailsDialog({ complaint, onOpenChange }: { complaint: ComplaintRow; onOpenChange: (open: boolean) => void }) {
  const Icon = COMPLAINT_CATEGORY_ICONS[complaint.category]
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2">
            <Icon className="mt-1 size-4 shrink-0 text-muted-foreground" />
            {complaint.title}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{COMPLAINT_CATEGORY_LABELS[complaint.category]}</Badge>
            <ComplaintStatusBadge status={complaint.status} />
            <ComplaintPriorityBadge priority={complaint.priority} />
            <span>{complaint.houseNumber ? `House ${formatHouse(complaint.block, complaint.houseNumber)}` : "Common area"}</span>
          </DialogDescription>
        </DialogHeader>
        {complaint.description && <p className="text-sm whitespace-pre-wrap">{complaint.description}</p>}
        {complaint.raisedBy && (
          <p className="text-xs text-muted-foreground">
            Raised by {complaint.raisedBy.fullName} ({USER_ROLE_LABELS[complaint.raisedBy.role]}) · {formatDateTime(complaint.createdAt)}
          </p>
        )}
        <ol className="relative grid gap-4 border-l pl-4">
          {complaint.history.map((entry, index) => (
            <li key={`${entry.at}-${index}`} className="relative">
              <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary" />
              <p className="text-sm font-medium">
                {LOG_TEXT[entry.action]}
                {entry.action === COMPLAINT_LOG_ACTION.STATUS && entry.status && ` → ${COMPLAINT_STATUS_LABELS[entry.status]}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {actorLabel(entry.name, entry.role)} · {formatDateTime(entry.at)}
              </p>
              {entry.note && <p className="mt-1 text-sm">“{entry.note}”</p>}
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  )
}
