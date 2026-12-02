"use client"

import { useState } from "react"
import { useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { HomeIcon, Loader2Icon, PencilIcon, PlusIcon, RepeatIcon, UsersRoundIcon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { ChangeMemberDialog } from "@/components/dashboard/members/member-change-dialogs"
import { OccupancyDialog } from "@/components/shared/occupancy-dialog"
import { RequestStatusBadge } from "@/components/shared/request-status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useMyHouse, useRequestHouse } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import { actorLabel, OCCUPANCY_LABELS, REQUEST_STATUS, type RequestStatus } from "@/lib/constants/requests"
import { formatDateTime, timeAgo } from "@/lib/format"
import { UserRole } from "@/lib/constants/roles"
import type { MyHouse } from "@/lib/services/request.service"
import { houseDetailsSchema, type HouseDetailsInput, type HouseDetailsValues } from "@/lib/validations/request"

/**
 * The user's block/wing and house number. Changes are sent as a request and only become the
 * verified house once a super admin, admin or committee member approves them.
 */
export function HouseDetailsCard({
  linkedToSociety,
  owner,
}: {
  linkedToSociety: boolean
  /** Set for owners: they can change occupancy and hand the house to a new owner. */
  owner?: { id: string; fullName: string }
}) {
  const isOwner = !!owner
  const [handingOver, setHandingOver] = useState(false)
  const { house, isLoading } = useMyHouse()
  const [open, setOpen] = useState(false)
  const [occupancyOpen, setOccupancyOpen] = useState(false)
  // Bumped on every open so the form starts from the latest values.
  const [formKey, setFormKey] = useState(0)
  const pending = house?.request?.status === REQUEST_STATUS.PENDING

  function openForm() {
    setFormKey((key) => key + 1)
    setOpen(true)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>House details</CardTitle>
        <CardDescription>
          Your block/wing and house number. Changes are verified by your society&apos;s admin or committee.
        </CardDescription>
        {linkedToSociety && house && (
          <CardAction>
            <Button variant="outline" className="cursor-pointer" onClick={openForm}>
              {house.verified || house.request ? <PencilIcon /> : <PlusIcon />}
              {pending ? "Update request" : house.verified ? "Change" : "Add house"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {!linkedToSociety ? (
          <p className="text-sm text-muted-foreground">You aren&apos;t linked to a society yet.</p>
        ) : isLoading || !house ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          <>
            {house.verified ? (
              <HouseRow house={house.verified} label="Verified house" status={REQUEST_STATUS.APPROVED} />
            ) : (
              !house.request && <p className="text-sm text-muted-foreground">No house details added yet.</p>
            )}
            {house.request && (
              <>
                <HouseRow
                  house={{ block: house.request.block, houseNumber: house.request.houseNumber ?? "" }}
                  label={`${house.verified ? "Requested change" : "Requested house"} · ${formatDateTime(house.request.createdAt)} (${timeAgo(house.request.createdAt)})`}
                  status={house.request.status}
                />
                {house.request.status === REQUEST_STATUS.REJECTED && (
                  <Alert variant="destructive">
                    <AlertTitle>
                      Rejected
                      {house.request.reviewedBy &&
                        ` by ${actorLabel(house.request.reviewedBy.name, house.request.reviewedBy.role, false)} · ${formatDateTime(house.request.reviewedBy.at)}`}
                    </AlertTitle>
                    <AlertDescription>
                      {house.request.rejectionReason || "No reason given."} You can send a corrected request.
                    </AlertDescription>
                  </Alert>
                )}
              </>
            )}
            {isOwner && house.verified && (
              <>
                <OccupancySection
                  house={house}
                  onChange={() => {
                    setFormKey((key) => key + 1)
                    setOccupancyOpen(true)
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3">
                  <p className="text-sm text-muted-foreground">Sold or handed over your house? Request a change of owner.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="cursor-pointer"
                    onClick={() => {
                      setFormKey((key) => key + 1)
                      setHandingOver(true)
                    }}
                  >
                    <RepeatIcon />
                    Change owner
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </CardContent>
      {house && <HouseRequestDialog key={formKey} house={house} open={open} onOpenChange={setOpen} />}
      {owner && house?.verified && (
        <ChangeMemberDialog
          key={`owner-${formKey}`}
          member={
            handingOver
              ? { id: owner.id, fullName: owner.fullName, role: UserRole.Owner, ...house.verified }
              : undefined
          }
          self
          needsApproval
          onOpenChange={(next) => !next && setHandingOver(false)}
        />
      )}
      {house && isOwner && (
        <OccupancyDialog
          key={`occupancy-${formKey}`}
          current={house.occupancy}
          pending={house.occupancyRequest?.status === REQUEST_STATUS.PENDING ? house.occupancyRequest.occupancy : null}
          needsApproval
          open={occupancyOpen}
          onOpenChange={setOccupancyOpen}
        />
      )}
    </Card>
  )
}

function HouseRow({
  house,
  label,
  status,
}: {
  house: { block: string | null; houseNumber: string }
  label: string
  status: RequestStatus
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <HomeIcon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium">
          {house.block ? `Block ${house.block} · ` : ""}House {house.houseNumber}
        </p>
      </div>
      <RequestStatusBadge status={status} label={status === REQUEST_STATUS.APPROVED ? "Verified" : undefined} />
    </div>
  )
}

/** Modal to request a block/wing and house number. Remount it (new `key`) to start fresh. */
function HouseRequestDialog({
  house,
  open,
  onOpenChange,
}: {
  house: MyHouse
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { requestHouse } = useRequestHouse()
  // Start from the open request, else the verified house.
  const start = house.request?.status === REQUEST_STATUS.PENDING ? house.request : house.verified
  const {
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<HouseDetailsInput, unknown, HouseDetailsValues>({
    resolver: zodResolver(houseDetailsSchema),
    defaultValues: { block: start?.block ?? "", houseNumber: start?.houseNumber ?? "" },
  })

  async function onSubmit(values: HouseDetailsValues) {
    if (house.blocks.length && !values.block) {
      setError("block", { message: "Select a block/wing" }, { shouldFocus: true })
      return
    }
    try {
      const { message } = await requestHouse(values)
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0]) setError(path as Path<HouseDetailsInput>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>House details</DialogTitle>
            <DialogDescription>
              Sent to your society&apos;s admin and committee for approval.
              {house.verified && " Your verified house stays until the change is approved."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {house.blocks.length > 0 ? (
              <Field data-invalid={!!errors.block}>
                <FieldLabel htmlFor="house-block">Block/Wing</FieldLabel>
                <NativeSelect id="house-block" className="w-full [&_select]:h-10" aria-invalid={!!errors.block} {...register("block")}>
                  <NativeSelectOption value="" disabled>
                    Select
                  </NativeSelectOption>
                  {house.blocks.map((block) => (
                    <NativeSelectOption key={block} value={block}>
                      {block}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {errors.block && <FieldError>{errors.block.message}</FieldError>}
              </Field>
            ) : (
              <FormField id="house-block" label="Block/Wing (optional)" autoComplete="off" error={errors.block?.message} {...register("block")} />
            )}
            <FormField
              id="house-number"
              label="House number"
              autoComplete="off"
              placeholder="e.g. 204"
              error={errors.houseNumber?.message}
              {...register("houseNumber")}
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              Send for approval
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Owners: who lives in the house, with the latest occupancy change request. */
function OccupancySection({ house, onChange }: { house: MyHouse; onChange: () => void }) {
  const request = house.occupancyRequest
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center gap-3">
        <div className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <UsersRoundIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Occupancy</p>
          <p className="font-medium">{house.occupancy ? OCCUPANCY_LABELS[house.occupancy] : "Not set"}</p>
        </div>
        <Button variant="outline" size="sm" className="cursor-pointer" onClick={onChange}>
          {request?.status === REQUEST_STATUS.PENDING ? "Update request" : "Change"}
        </Button>
      </div>
      {request?.occupancy && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">
            Requested {OCCUPANCY_LABELS[request.occupancy]} · {formatDateTime(request.createdAt)} ({timeAgo(request.createdAt)})
          </span>
          <RequestStatusBadge status={request.status} />
          {request.status === REQUEST_STATUS.REJECTED && (
            <span className="w-full text-destructive">
              {request.reviewedBy &&
                `Rejected by ${actorLabel(request.reviewedBy.name, request.reviewedBy.role, false)} · ${formatDateTime(request.reviewedBy.at)}: `}
              {request.rejectionReason || "No reason given."}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
