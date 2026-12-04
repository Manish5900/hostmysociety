"use client"

import { useState } from "react"
import { CalendarIcon, CheckIcon, HistoryIcon, PencilIcon, InboxIcon, Loader2Icon, MailIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { describeRequest } from "@/components/dashboard/requests/describe-request"
import { EditRequestDialog } from "@/components/dashboard/requests/edit-request-dialog"
import { RequestHistoryDialog } from "@/components/dashboard/requests/request-history-dialog"
import { DataTable, type DataTableColumn, type DataTableSort } from "@/components/shared/data-table"
import { DateTime } from "@/components/shared/date-time"
import { RequestStatusBadge } from "@/components/shared/request-status-badge"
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
import { useRequests, useReviewRequest } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import { formatDate } from "@/lib/format"
import {
  actorLabel,
  REQUEST_STATUS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE,
  REQUEST_TYPE_LABELS,
  type RequestStatus,
  type RequestType,
} from "@/lib/constants/requests"
import { USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"
import type { RequestRow } from "@/lib/services/request.service"
import { formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 10

const TONES = {
  approve: "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 hover:text-emerald-700 dark:text-emerald-400",
  reject: "bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive",
  history: "bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary dark:bg-primary/20 dark:text-brand-900",
  edit: "bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary dark:bg-primary/20 dark:text-brand-900",
}

const iconButton = (tone: keyof typeof TONES) =>
  cn(
    buttonVariants({ variant: "ghost", size: "icon" }),
    "size-8 cursor-pointer rounded-md disabled:cursor-not-allowed [&_svg:not([class*='size-'])]:size-4",
    TONES[tone]
  )

type RequestsTableProps = {
  /** Super admin only: societies to filter by. */
  societies?: { id: string; name: string }[]
  /** Super admin, admin and committee members review; everyone else only sees their own requests. */
  isReviewer: boolean
  /** Types offered in the filter: the ones the viewer can see. */
  requestTypes: readonly RequestType[]
}

/** Requests with type, status and society filters, and approve / reject for reviewers. */
export function RequestsTable({ societies, isReviewer, requestTypes }: RequestsTableProps) {
  const [status, setStatus] = useState<string>(isReviewer ? REQUEST_STATUS.PENDING : "")
  const [type, setType] = useState("")
  const [societyId, setSocietyId] = useState("")
  const [page, setPage] = useState(1)
  // No sort chosen: the API's default (pending oldest first, otherwise newest first).
  const [sort, setSort] = useState<DataTableSort>()
  const [approving, setApproving] = useState<RequestRow>()
  const [historyOf, setHistoryOf] = useState<RequestRow>()
  const [editing, setEditing] = useState<RequestRow>()
  const [rejecting, setRejecting] = useState<RequestRow>()
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)

  const { requests, totalPages, isLoading, isValidating, error, mutate } = useRequests({
    status,
    type,
    societyId,
    sortBy: sort?.id === "requestedBy" ? "requestedBy" : sort ? "createdAt" : undefined,
    sortDir: sort?.direction,
    page,
    limit: PAGE_SIZE,
  })
  const { reviewRequest } = useReviewRequest()

  async function review(request: RequestRow, action: "approve" | "reject", rejectReason = "") {
    setBusy(true)
    try {
      const { message } = await reviewRequest({ requestId: request.id, values: { action, reason: rejectReason } })
      if (message.includes("couldn't")) toast.warning(message)
      else toast.success(message)
      setApproving(undefined)
      setRejecting(undefined)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Something went wrong")
    } finally {
      setBusy(false)
    }
  }

  const resetPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setPage(1)
  }

  const columns: DataTableColumn<RequestRow>[] = [
    {
      id: "type",
      header: "Request type",
      cell: (request) => (
        <Badge variant="outline" className="whitespace-nowrap">
          {REQUEST_TYPE_LABELS[request.type]}
        </Badge>
      ),
    },
    {
      id: "details",
      header: "Details",
      className: "whitespace-normal",
      cell: (request) => (
        <div className="min-w-48 space-y-0.5">
          <div className="font-medium">{describeRequest(request).summary}</div>
          {/* Changes and adds name a new person: show their email so the reviewer knows who gets the house. */}
          {request.person && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <MailIcon className="size-3 shrink-0" />
              <span className="break-all">
                {(request.type === REQUEST_TYPE.CHANGE_OWNER || request.type === REQUEST_TYPE.CHANGE_TENANT) && "New: "}
                {request.type === REQUEST_TYPE.OCCUPANCY_CHANGE && "Tenant: "}
                {request.person.email}
              </span>
            </div>
          )}
          {request.transferDate && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarIcon className="size-3 shrink-0" />
              Ownership transferred on {formatDate(request.transferDate)}
            </div>
          )}
          {request.rentedFrom && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarIcon className="size-3 shrink-0" />
              Rented from {formatDate(request.rentedFrom)}
            </div>
          )}
          {request.note && <div className="text-xs text-muted-foreground">“{request.note}”</div>}
        </div>
      ),
    },
    {
      id: "requestedBy",
      header: "Requested by",
      sortable: true,
      cell: (request) =>
        request.selfRegistered ? (
          <>
            <div>{request.person ? `${request.person.firstName} ${request.person.lastName}` : "Resident"}</div>
            <div className="text-xs text-muted-foreground">Self-registered (join link)</div>
          </>
        ) : // Any super admin (account or API key) shows as just "Super Admin".
        request.requestedBy && request.requestedBy.role !== UserRole.SuperAdmin ? (
          <>
            <div>{request.requestedBy.fullName}</div>
            <div className="text-xs text-muted-foreground">{USER_ROLE_LABELS[request.requestedBy.role]}</div>
          </>
        ) : (
          <span>{USER_ROLE_LABELS[UserRole.SuperAdmin]}</span>
        ),
    },
    ...(societies
      ? [{ id: "society", header: "Society", cell: (request: RequestRow) => request.society?.name ?? "—" }]
      : []),
    {
      id: "status",
      header: "Status",
      className: "whitespace-normal",
      cell: (request) => (
        <div className="space-y-1">
          <RequestStatusBadge status={request.status} />
          {request.reviewedBy && (
            <div className="text-xs text-muted-foreground">
              by {actorLabel(request.reviewedBy.name, request.reviewedBy.role)}
              <br />
              {formatDateTime(request.reviewedBy.at)}
            </div>
          )}
          {request.status === REQUEST_STATUS.REJECTED && request.rejectionReason && (
            <div className="max-w-48 text-xs text-destructive">{request.rejectionReason}</div>
          )}
        </div>
      ),
    },
    { id: "requestedAt", header: "Requested", sortable: true, cell: (request) => <DateTime value={request.createdAt} /> },
    {
      id: "actions",
      header: "Actions",
      align: "center",
      cell: (request) => {
        const reviewable = isReviewer && request.status === REQUEST_STATUS.PENDING
        const hint = request.canReview ? undefined : "You can't review your own request"
        return (
          <div className="flex justify-center gap-1.5">
            {reviewable && (
              <>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-label="Approve request"
                        className={iconButton("approve")}
                        disabled={!request.canReview}
                        onClick={() => setApproving(request)}
                      />
                    }
                  >
                    <CheckIcon />
                  </TooltipTrigger>
                  <TooltipContent>{hint ?? "Approve"}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-label="Reject request"
                        className={iconButton("reject")}
                        disabled={!request.canReview}
                        onClick={() => {
                          setReason("")
                          setRejecting(request)
                        }}
                      />
                    }
                  >
                    <XIcon />
                  </TooltipTrigger>
                  <TooltipContent>{hint ?? "Reject"}</TooltipContent>
                </Tooltip>
              </>
            )}
            {request.canEdit && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button type="button" aria-label="Edit request" className={iconButton("edit")} onClick={() => setEditing(request)} />
                  }
                >
                  <PencilIcon />
                </TooltipTrigger>
                <TooltipContent>Edit</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-label="View history"
                    className={iconButton("history")}
                    onClick={() => setHistoryOf(request)}
                  />
                }
              >
                <HistoryIcon />
              </TooltipTrigger>
              <TooltipContent>History</TooltipContent>
            </Tooltip>
          </div>
        )
      },
    },
  ]

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 p-4 pt-0 sm:flex-row sm:flex-wrap sm:items-center">
          <NativeSelect
            className="sm:w-48"
            aria-label="Filter by request type"
            value={type}
            onChange={(event) => resetPage(setType)(event.target.value)}
          >
            <NativeSelectOption value="">All request types</NativeSelectOption>
            {requestTypes.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {REQUEST_TYPE_LABELS[value]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            className="sm:w-40"
            aria-label="Filter by status"
            value={status}
            onChange={(event) => resetPage(setStatus)(event.target.value)}
          >
            <NativeSelectOption value="">All statuses</NativeSelectOption>
            {(Object.values(REQUEST_STATUS) as RequestStatus[]).map((value) => (
              <NativeSelectOption key={value} value={value}>
                {REQUEST_STATUS_LABELS[value]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {societies && (
            <NativeSelect
              className="sm:w-56"
              aria-label="Filter by society"
              value={societyId}
              onChange={(event) => resetPage(setSocietyId)(event.target.value)}
            >
              <NativeSelectOption value="">All societies</NativeSelectOption>
              {societies.map((society) => (
                <NativeSelectOption key={society.id} value={society.id}>
                  {society.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </div>

        <DataTable
          columns={columns}
          data={requests}
          getRowId={(request) => request.id}
          className={isValidating && !isLoading ? "opacity-60 transition-opacity" : undefined}
          isLoading={isLoading}
          error={
            error && (
              <>
                Couldn&apos;t load requests.{" "}
                <Button variant="link" className="h-auto p-0" onClick={() => mutate()}>
                  Try again
                </Button>
              </>
            )
          }
          empty={{
            icon: <InboxIcon />,
            title: status === REQUEST_STATUS.PENDING ? "No pending requests" : "No requests found",
            description: isReviewer
              ? "House details, member additions, removals, changes and occupancy changes appear here."
              : "Requests you send appear here with their status.",
          }}
          pagination={requests && { page, totalPages, onPageChange: setPage, className: "px-5 pb-5" }}
          sort={sort}
          onSortChange={(next) => {
            setSort(next)
            setPage(1)
          }}
        />
      </CardContent>

      <RequestHistoryDialog request={historyOf} onOpenChange={(open) => !open && setHistoryOf(undefined)} />
      {editing && (
        <EditRequestDialog key={editing.id} request={editing} onOpenChange={(open) => !open && setEditing(undefined)} />
      )}

      <AlertDialog open={!!approving} onOpenChange={(open) => !busy && !open && setApproving(undefined)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Approve {approving && REQUEST_TYPE_LABELS[approving.type].toLowerCase()} request?</AlertDialogTitle>
            <AlertDialogDescription>{approving && describeRequest(approving).effect}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={busy}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="cursor-pointer"
              disabled={busy}
              onClick={() => approving && review(approving, "approve")}
            >
              {busy && <Loader2Icon className="animate-spin" />}
              Approve
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!rejecting} onOpenChange={(open) => !busy && !open && setRejecting(undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject {rejecting && REQUEST_TYPE_LABELS[rejecting.type].toLowerCase()} request?</DialogTitle>
            <DialogDescription>
              {rejecting && describeRequest(rejecting).summary}. Nothing changes; the requester sees the reason.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="reject-reason">Reason (optional)</FieldLabel>
            <Textarea
              id="reject-reason"
              maxLength={200}
              placeholder="e.g. This house is registered to another owner."
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={busy} />}>
              Cancel
            </DialogClose>
            <Button
              variant="destructive"
              className="cursor-pointer"
              disabled={busy}
              onClick={() => rejecting && review(rejecting, "reject", reason.trim())}
            >
              {busy && <Loader2Icon className="animate-spin" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
