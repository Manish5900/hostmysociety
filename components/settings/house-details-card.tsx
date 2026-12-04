"use client"

import { useState } from "react"
import { useFieldArray, useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { HomeIcon, Loader2Icon, PencilIcon, PlusIcon, RepeatIcon, Trash2Icon, UserRoundIcon, UsersRoundIcon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { ChangeMemberDialog } from "@/components/dashboard/members/member-change-dialogs"
import { OccupancyDialog } from "@/components/shared/occupancy-dialog"
import { ChangeOwnerPendingBadge, RequestStatusBadge, SoldOutBadge } from "@/components/shared/request-status-badge"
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
import { useMyHouses, useRequestHouse } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import { actorLabel, formatHouse, OCCUPANCY_LABELS, REQUEST_STATUS, REQUEST_TYPE, type RequestStatus } from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import { formatDate, formatDateTime, timeAgo } from "@/lib/format"
import { houseKey, type HouseRef } from "@/lib/houses"
import type { MyHouseItem, RequestItem } from "@/lib/services/request.service"
import {
  addHousesSchema,
  houseDetailsSchema,
  type AddHousesInput,
  type AddHousesValues,
  type HouseDetailsInput,
  type HouseDetailsValues,
} from "@/lib/validations/request"

/**
 * The user's verified houses (owners may own several, tenants rent several) and their house requests.
 * Adding or changing a house is sent as a request and only shows as verified once a super admin, admin
 * or committee member approves it.
 */
export function HouseDetailsCard({
  linkedToSociety,
  applyDirectly = false,
  owner,
  canSetOccupancy = false,
}: {
  linkedToSociety: boolean
  /** Super admin / admin: their own houses are saved straight away (no approval). */
  applyDirectly?: boolean
  /** Set for owners: they can hand a house to a new owner. */
  owner?: { id: string; fullName: string }
  /** Owners, admins and committee members: they set who lives in each of their houses. */
  canSetOccupancy?: boolean
}) {
  const { myHouses, isLoading } = useMyHouses()
  // Bumped on every open so dialogs start from the latest values.
  const [formKey, setFormKey] = useState(0)
  const [houseForm, setHouseForm] = useState<{ from?: HouseRef } | null>(null)
  const [occupancyOf, setOccupancyOf] = useState<MyHouseItem>()
  const [handingOver, setHandingOver] = useState<MyHouseItem>()
  const houses = myHouses?.houses ?? []

  function open<T>(set: (value: T) => void, value: T) {
    setFormKey((key) => key + 1)
    set(value)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>House(s) details</CardTitle>
        <CardDescription>
          {applyDirectly
            ? "Your houses in the society. As an admin, new houses and changes are saved straight away."
            : "Your houses in the society. New houses and changes are verified by your society's admin or committee."}
        </CardDescription>
        {linkedToSociety && myHouses && (
          <CardAction>
            <Button variant="outline" className="cursor-pointer" onClick={() => open(setHouseForm, {})}>
              <PlusIcon />
              Add house
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {!linkedToSociety ? (
          <p className="text-sm text-muted-foreground">You aren&apos;t linked to a society yet.</p>
        ) : isLoading || !myHouses ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          <>
            {houses.length === 0 && myHouses.requests.length === 0 && myHouses.soldHouses.length === 0 && (
              <p className="text-sm text-muted-foreground">No house details added yet.</p>
            )}

            {houses.map((house) => {
              const sale = house.changeOwnerRequest
              // A change of owner waiting for approval locks the house until it's decided.
              const selling = sale?.status === REQUEST_STATUS.PENDING
              return (
                <div key={houseKey(house)} className="space-y-3 rounded-lg border p-3">
                  <HouseRow
                    house={house}
                    label="Verified house"
                    status={REQUEST_STATUS.APPROVED}
                    badge={selling ? <ChangeOwnerPendingBadge /> : undefined}
                    action={
                      !selling && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="cursor-pointer"
                          onClick={() => open(setHouseForm, { from: house })}
                        >
                          <PencilIcon />
                          Change
                        </Button>
                      )
                    }
                  />
                  {canSetOccupancy && (
                    <OccupancyRow house={house} locked={selling} onChange={() => open(setOccupancyOf, house)} />
                  )}
                  {owner && (
                    <>
                      {sale && selling ? (
                        <div className="space-y-1 border-t pt-3 text-sm">
                          <p>
                            <span className="text-muted-foreground">New owner: </span>
                            <span className="font-medium">
                              {sale.person ? `${sale.person.firstName} ${sale.person.lastName}` : "—"}
                            </span>
                            {sale.person && <span className="text-muted-foreground"> · {sale.person.email}</span>}
                          </p>
                          <p className="text-muted-foreground">
                            {sale.transferDate && <>Ownership transferred on {formatDate(sale.transferDate)}. </>}
                            Requested {formatDateTime(sale.createdAt)} ({timeAgo(sale.createdAt)}). Waiting for the admin or
                            committee; this house can&apos;t be changed until then.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2 border-t pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm text-muted-foreground">Sold or handed over this house?</p>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="cursor-pointer"
                              onClick={() => open(setHandingOver, house)}
                            >
                              <RepeatIcon />
                              Change owner
                            </Button>
                          </div>
                          {sale?.status === REQUEST_STATUS.REJECTED && (
                            <p className="text-sm text-destructive">
                              Change of owner
                              {sale.person ? ` to ${sale.person.firstName} ${sale.person.lastName}` : ""} rejected
                              {sale.reviewedBy &&
                                ` by ${actorLabel(sale.reviewedBy.name, sale.reviewedBy.role, false)} · ${formatDateTime(sale.reviewedBy.at)}`}
                              : {sale.rejectionReason || "No reason given."}
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )
            })}

            {myHouses.requests.map((request) => (
              <HouseRequestRow key={request.id} request={request} />
            ))}

            {/* Sold through Change owner: kept for reference, no actions. */}
            {myHouses.soldHouses.map((sold) => (
              <div key={`sold-${houseKey(sold)}`} className="rounded-lg border bg-muted/30 p-3 opacity-80">
                <HouseRow
                  house={sold}
                  label={
                    sold.transferredOn
                      ? `Sold${sold.soldTo ? ` to ${sold.soldTo}` : ""} · ownership transferred on ${formatDate(sold.transferredOn)}`
                      : `Sold${sold.soldTo ? ` to ${sold.soldTo}` : ""} · ${formatDateTime(sold.soldAt)} (${timeAgo(sold.soldAt)})`
                  }
                  badge={<SoldOutBadge />}
                />
              </div>
            ))}
          </>
        )}
      </CardContent>

      {myHouses && houseForm && !houseForm.from && (
        <AddHousesDialog
          applyDirectly={applyDirectly}
          key={formKey}
          blocks={myHouses.blocks}
          open
          onOpenChange={(next) => !next && setHouseForm(null)}
        />
      )}
      {myHouses && houseForm?.from && (
        <HouseRequestDialog
          applyDirectly={applyDirectly}
          key={formKey}
          blocks={myHouses.blocks}
          from={houseForm.from}
          open
          onOpenChange={(next) => !next && setHouseForm(null)}
        />
      )}
      {owner && (
        <ChangeMemberDialog
          key={`owner-${formKey}`}
          member={
            handingOver
              ? { id: owner.id, fullName: owner.fullName, role: UserRole.Owner, houses, house: handingOver }
              : undefined
          }
          self
          needsApproval
          onOpenChange={(next) => !next && setHandingOver(undefined)}
        />
      )}
      {canSetOccupancy && occupancyOf && (
        <OccupancyDialog
          key={`occupancy-${formKey}`}
          houses={houses.map((house) => ({
            ...house,
            pending:
              house.occupancyRequest?.status === REQUEST_STATUS.PENDING ? house.occupancyRequest.occupancy : null,
          }))}
          house={occupancyOf}
          // Admins' own changes apply straight away; owners and committee members send a request.
          needsApproval={!applyDirectly}
          open
          onOpenChange={(next) => !next && setOccupancyOf(undefined)}
        />
      )}
    </Card>
  )
}

function HouseRow({
  house,
  label,
  status,
  badge,
  action,
}: {
  house: { block: string | null; houseNumber: string }
  label: string
  status?: RequestStatus
  /** Replaces the status chip (e.g. "Sold out"). */
  badge?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <HomeIcon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium">
          {house.block ? `Block ${house.block} · ` : ""}House {house.houseNumber}
        </p>
      </div>
      {badge ??
        (status && <RequestStatusBadge status={status} label={status === REQUEST_STATUS.APPROVED ? "Verified" : undefined} />)}
      {action}
    </div>
  )
}

/** An open or rejected House add / House change request. */
function HouseRequestRow({ request }: { request: RequestItem }) {
  const isChange = request.type === REQUEST_TYPE.HOUSE_CHANGE
  const from = formatHouse(request.fromBlock, request.fromHouseNumber)
  const label = `${isChange ? `Requested change${from ? ` of ${from}` : ""}` : "Requested house"} · ${formatDateTime(request.createdAt)} (${timeAgo(request.createdAt)})`
  return (
    <div className="space-y-3 rounded-lg border border-dashed p-3">
      {request.houses.map((house, index) => (
        <HouseRow
          key={houseKey(house)}
          house={house}
          label={request.houses.length > 1 ? `${label} · ${index + 1} of ${request.houses.length}` : label}
          status={request.status}
        />
      ))}
      {request.status === REQUEST_STATUS.REJECTED && (
        <Alert variant="destructive">
          <AlertTitle>
            Rejected
            {request.reviewedBy &&
              ` by ${actorLabel(request.reviewedBy.name, request.reviewedBy.role, false)} · ${formatDateTime(request.reviewedBy.at)}`}
          </AlertTitle>
          <AlertDescription>{request.rejectionReason || "No reason given."} You can send a corrected request.</AlertDescription>
        </Alert>
      )}
    </div>
  )
}

const MAX_HOUSES = 10
const emptyHouse = { block: "", houseNumber: "" }

/**
 * Modal to request one or more new houses, sent as a single House add request (approved together).
 * Remount (new `key`) to start fresh.
 */
function AddHousesDialog({
  blocks,
  applyDirectly,
  open,
  onOpenChange,
}: {
  blocks: string[]
  /** Admins: saved straight away, so no approval wording. */
  applyDirectly: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { requestHouse } = useRequestHouse()
  const {
    control,
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AddHousesInput, unknown, AddHousesValues>({
    resolver: zodResolver(addHousesSchema),
    defaultValues: { houses: [emptyHouse] },
  })
  const { fields, append, remove } = useFieldArray({ control, name: "houses" })

  async function onSubmit({ houses }: AddHousesValues) {
    if (blocks.length) {
      const missing = houses.findIndex((house) => !house.block)
      if (missing >= 0) {
        setError(`houses.${missing}.block`, { message: "Select a block/wing" }, { shouldFocus: true })
        return
      }
    }
    // All houses go in one House add request: one approval for the admin or committee.
    const [first, ...moreHouses] = houses
    try {
      const { message } = await requestHouse({ ...first, moreHouses })
      toast.success(
        houses.length === 1
          ? message
          : applyDirectly
            ? `${houses.length} houses added.`
            : `Request for ${houses.length} houses sent for approval.`
      )
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      // Server paths: "block" / "houseNumber" (house 1) or "moreHouses.<i>.<field>" (house i + 2).
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        const match = /^(?:moreHouses\.(\d+)\.)?(block|houseNumber)$/.exec(path)
        if (!match || !messages?.[0]) continue
        const index = match[1] === undefined ? 0 : Number(match[1]) + 1
        setError(`houses.${index}.${match[2] as "block" | "houseNumber"}`, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
      return
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid min-h-0 gap-4">
          <DialogHeader>
            <DialogTitle>{fields.length > 1 ? "Add houses" : "Add a house"}</DialogTitle>
            <DialogDescription>
              {applyDirectly
                ? "Saved to your profile straight away. Each house must not already be linked to another member."
                : fields.length > 1
                  ? "Sent as one request to your society's admin and committee: all houses are approved together."
                  : "Sent to your society's admin and committee for approval."}{" "}
              Your other houses stay as they are.
            </DialogDescription>
          </DialogHeader>

          <div className="-mx-1 grid max-h-[55vh] gap-4 overflow-y-auto px-1">
            {fields.map((field, index) => {
              const rowErrors = errors.houses?.[index]
              return (
                <div key={field.id} className="grid gap-3 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">House {index + 1}</p>
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                        aria-label={`Remove house ${index + 1}`}
                        disabled={isSubmitting}
                        onClick={() => remove(index)}
                      >
                        <Trash2Icon />
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {blocks.length > 0 ? (
                      <Field data-invalid={!!rowErrors?.block}>
                        <FieldLabel htmlFor={`house-${index}-block`}>Block/Wing</FieldLabel>
                        <NativeSelect
                          id={`house-${index}-block`}
                          className="w-full [&_select]:h-10"
                          aria-invalid={!!rowErrors?.block}
                          {...register(`houses.${index}.block`)}
                        >
                          <NativeSelectOption value="" disabled>
                            Select
                          </NativeSelectOption>
                          {blocks.map((block) => (
                            <NativeSelectOption key={block} value={block}>
                              {block}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                        {rowErrors?.block && <FieldError>{rowErrors.block.message}</FieldError>}
                      </Field>
                    ) : (
                      <FormField
                        id={`house-${index}-block`}
                        label="Block/Wing (optional)"
                        autoComplete="off"
                        error={rowErrors?.block?.message}
                        {...register(`houses.${index}.block`)}
                      />
                    )}
                    <FormField
                      id={`house-${index}-number`}
                      label="House number"
                      autoComplete="off"
                      placeholder="e.g. 204"
                      error={rowErrors?.houseNumber?.message}
                      {...register(`houses.${index}.houseNumber`)}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {fields.length < MAX_HOUSES && (
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer justify-self-start border-dashed"
              disabled={isSubmitting}
              onClick={() => append(emptyHouse, { focusName: `houses.${fields.length}.${blocks.length ? "block" : "houseNumber"}` })}
            >
              <PlusIcon />
              Add another house
            </Button>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              {applyDirectly ? (fields.length > 1 ? "Add houses" : "Add house") : "Send for approval"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Modal to change one of the user's houses (`from`) to another. Remount (new `key`) to start fresh. */
function HouseRequestDialog({
  blocks,
  applyDirectly,
  from,
  open,
  onOpenChange,
}: {
  blocks: string[]
  /** Admins: saved straight away, so no approval wording. */
  applyDirectly: boolean
  from?: HouseRef
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { requestHouse } = useRequestHouse()
  const {
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<HouseDetailsInput, unknown, HouseDetailsValues>({
    resolver: zodResolver(houseDetailsSchema),
    defaultValues: { block: from?.block ?? "", houseNumber: from?.houseNumber ?? "" },
  })

  async function onSubmit(values: HouseDetailsValues) {
    if (blocks.length && !values.block) {
      setError("block", { message: "Select a block/wing" }, { shouldFocus: true })
      return
    }
    try {
      const payload = from ? { ...values, from: { block: from.block ?? "", houseNumber: from.houseNumber } } : values
      const { message } = await requestHouse(payload)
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

  const fromLabel = from ? formatHouse(from.block, from.houseNumber) : ""

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{from ? `Change ${fromLabel}` : "Add a house"}</DialogTitle>
            <DialogDescription>
              {applyDirectly
                ? `${fromLabel} changes straight away. The new house must not already be linked to another member.`
                : `Sent to your society's admin and committee for approval. ${fromLabel} stays verified until the change is approved.`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {blocks.length > 0 ? (
              <Field data-invalid={!!errors.block}>
                <FieldLabel htmlFor="house-block">Block/Wing</FieldLabel>
                <NativeSelect id="house-block" className="w-full [&_select]:h-10" aria-invalid={!!errors.block} {...register("block")}>
                  <NativeSelectOption value="" disabled>
                    Select
                  </NativeSelectOption>
                  {blocks.map((block) => (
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
              {applyDirectly ? "Save change" : "Send for approval"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Owners: who lives in the house, with the latest occupancy change request. */
function OccupancyRow({ house, locked = false, onChange }: { house: MyHouseItem; locked?: boolean; onChange: () => void }) {
  const request = house.occupancyRequest
  return (
    <div className="space-y-2 border-t pt-3">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <UsersRoundIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Occupancy</p>
          <p className="font-medium">{house.occupancy ? OCCUPANCY_LABELS[house.occupancy] : "Not set"}</p>
        </div>
        {!locked && (
          <Button variant="outline" size="sm" className="cursor-pointer" onClick={onChange}>
            {request?.status === REQUEST_STATUS.PENDING ? "Update request" : "Change"}
          </Button>
        )}
      </div>
      {request?.occupancy && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">
            Requested {OCCUPANCY_LABELS[request.occupancy]} · {formatDateTime(request.createdAt)} ({timeAgo(request.createdAt)})
          </span>
          <RequestStatusBadge status={request.status} />
          {/* Rented: the tenant to be invited with the change. */}
          {request.person && (
            <span className="flex w-full flex-wrap items-center gap-x-1.5 text-muted-foreground">
              <UserRoundIcon className="size-3.5 shrink-0" />
              Tenant: <span className="font-medium text-foreground">{`${request.person.firstName} ${request.person.lastName}`}</span>·{" "}
              {request.person.email}
              {request.rentedFrom && <> · rented from {formatDate(request.rentedFrom)}</>}
            </span>
          )}
          {request.status === REQUEST_STATUS.REJECTED && (
            <span className="w-full text-destructive">
              {request.reviewedBy &&
                `Rejected by ${actorLabel(request.reviewedBy.name, request.reviewedBy.role, false)} · ${formatDateTime(request.reviewedBy.at)}: `}
              {request.rejectionReason || "No reason given."}
            </span>
          )}
        </div>
      )}
      {/* Tenants living in the house now. */}
      {house.tenants.length > 0 && (
        <div className="space-y-2 rounded-md bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">{house.tenants.length === 1 ? "Tenant" : "Tenants"}</p>
          {house.tenants.map((tenant) => (
            <div key={tenant.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <UserRoundIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="font-medium">{tenant.fullName}</span>
              <span className="break-all text-muted-foreground">{tenant.email}</span>
              {tenant.rentedFrom && (
                <span className="text-muted-foreground">· rented from {formatDate(tenant.rentedFrom)}</span>
              )}
              {tenant.invited && <RequestStatusBadge status={REQUEST_STATUS.PENDING} label="Invited" />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
