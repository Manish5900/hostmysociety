"use client"

import { useState } from "react"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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
import { defaultHouseKey, HouseSelect } from "@/components/shared/house-select"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { z } from "zod"
import { FormField } from "@/components/auth/form-field"
import { DatePicker } from "@/components/shared/date-picker"
import { useRaiseRequest } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import { formatHouse, OCCUPANCY, OCCUPANCY_LABELS, REQUEST_TYPE, type Occupancy } from "@/lib/constants/requests"
import { findHouse, parseHouseKey, type HouseRef } from "@/lib/houses"
import { personSchema, type PersonValues } from "@/lib/validations/request"

/** One of the owner's houses, with its occupancy and the value of an open request (preselected). */
export type OccupancyHouse = HouseRef & { occupancy: Occupancy | null; pending?: Occupancy | null }

type OccupancyDialogProps = {
  /** The owner's houses; picked from a select when there are several and `house` isn't set. */
  houses: readonly OccupancyHouse[]
  /** Fixes which house. */
  house?: HouseRef
  /** The owner whose house it is; leave out for the signed-in owner's own houses. */
  owner?: { id: string; fullName: string }
  /** Committee members and owners send a request; super admin and admin apply it straight away. */
  needsApproval: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Modal to change who lives in one of an owner's houses. Remount it (new `key`) to start fresh. */
export function OccupancyDialog({ houses, house: fixed, owner, needsApproval, open, onOpenChange }: OccupancyDialogProps) {
  const { raiseRequest, isRaising } = useRaiseRequest()
  const [key, setKey] = useState(() => defaultHouseKey(houses, fixed))
  const selected = key ? findHouse(houses, parseHouseKey(key)) : undefined
  const [occupancy, setOccupancy] = useState<string>(selected?.pending ?? "")
  const [error, setError] = useState<string>()
  const [houseError, setHouseError] = useState<string>()
  // Rented: the tenant to invite to the house along with the change.
  const [tenant, setTenant] = useState<PersonValues>({ firstName: "", lastName: "", email: "" })
  const [tenantErrors, setTenantErrors] = useState<Partial<Record<keyof PersonValues, string>>>({})
  // Rented: the day the house is rented to the tenant from.
  const [rentedFrom, setRentedFrom] = useState("")
  const [rentedFromError, setRentedFromError] = useState<string>()
  const rented = occupancy === OCCUPANCY.RENTED
  const setTenantField = (field: keyof PersonValues, value: string) => {
    setTenant((prev) => ({ ...prev, [field]: value }))
    setTenantErrors((prev) => ({ ...prev, [field]: undefined }))
  }
  const current = selected?.occupancy ?? null
  // Your own house's first occupancy (Owner-occupied / Vacant) is saved without approval (same rule as the server).
  const firstSelfSetup = !owner && !current && !!occupancy && !rented
  const approval = needsApproval && !firstSelfSetup
  const label = selected ? formatHouse(selected.block, selected.houseNumber) : null

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!selected) {
      setHouseError("Select a house")
      return
    }
    if (!occupancy) {
      setError("Select an occupancy")
      return
    }
    let tenantValues: PersonValues | undefined
    if (rented) {
      const parsed = personSchema.safeParse(tenant)
      if (!parsed.success) {
        const fields = z.flattenError(parsed.error).fieldErrors
        setTenantErrors({ firstName: fields.firstName?.[0], lastName: fields.lastName?.[0], email: fields.email?.[0] })
        return
      }
      tenantValues = parsed.data
      if (!rentedFrom) {
        setRentedFromError("Pick the date it's rented from")
        return
      }
    }
    try {
      const { message } = await raiseRequest({
        type: REQUEST_TYPE.OCCUPANCY_CHANGE,
        occupancy: occupancy as Occupancy,
        memberId: owner?.id,
        house: { block: selected.block ?? "", houseNumber: selected.houseNumber },
        tenant: tenantValues,
        rentedFrom: rented ? rentedFrom : undefined,
        note: "",
      })
      toast.success(message)
      onOpenChange(false)
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : "Something went wrong"
      if (err instanceof ApiClientError && err.fieldErrors?.rentedFrom) {
        setRentedFromError(err.fieldErrors.rentedFrom[0])
      } else if (err instanceof ApiClientError && (err.fieldErrors?.email || err.fieldErrors?.tenant)) {
        setTenantErrors({ email: err.fieldErrors.email?.[0] ?? err.fieldErrors.tenant?.[0] })
      } else {
        setError(err instanceof ApiClientError ? (err.fieldErrors?.occupancy?.[0] ?? message) : message)
      }
      toast.error(message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isRaising && onOpenChange(next)}>
      <DialogContent className={rented ? "max-h-[90svh] overflow-y-auto sm:max-w-md" : "sm:max-w-sm"}>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{label && (fixed || houses.length === 1) ? `Occupancy of ${label}` : "House occupancy"}</DialogTitle>
            <DialogDescription>
              {owner ? `Who lives in ${owner.fullName}'s house.` : "Who lives in your house."}
              {approval && " Sent to the admin and committee for approval."}
              {needsApproval && firstSelfSetup && " Setting it for the first time is saved straight away."}
            </DialogDescription>
          </DialogHeader>
          {!fixed && houses.length > 1 && (
            <HouseSelect
              id="occupancy-house"
              houses={houses}
              value={key}
              onChange={(next) => {
                setKey(next)
                setHouseError(undefined)
                setOccupancy(findHouse(houses, parseHouseKey(next))?.pending ?? "")
                setError(undefined)
              }}
              error={houseError}
            />
          )}
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="occupancy">Occupancy</FieldLabel>
            <NativeSelect
              id="occupancy"
              className="w-full [&_select]:h-10"
              aria-invalid={!!error}
              value={occupancy}
              onChange={(event) => {
                setOccupancy(event.target.value)
                setError(undefined)
              }}
            >
              <NativeSelectOption value="" disabled>
                Select
              </NativeSelectOption>
              {Object.values(OCCUPANCY).map((value) => (
                <NativeSelectOption key={value} value={value} disabled={value === current}>
                  {OCCUPANCY_LABELS[value]}
                  {value === current ? " (current)" : ""}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {error && <FieldError>{error}</FieldError>}
          </Field>
          {rented && (
            <div className="grid gap-3 rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Tenant</p>
                <p className="text-xs text-muted-foreground">
                  {needsApproval
                    ? "Invited to the house once the change is approved."
                    : "Invited to the house straight away."}{" "}
                  They get an email with their own password, or the house is added to their account if they already rent
                  here.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  id="tenant-firstName"
                  label="First name"
                  autoComplete="off"
                  value={tenant.firstName}
                  onChange={(event) => setTenantField("firstName", event.target.value)}
                  error={tenantErrors.firstName}
                />
                <FormField
                  id="tenant-lastName"
                  label="Last name"
                  autoComplete="off"
                  value={tenant.lastName}
                  onChange={(event) => setTenantField("lastName", event.target.value)}
                  error={tenantErrors.lastName}
                />
              </div>
              <FormField
                id="tenant-email"
                label="Email"
                type="email"
                autoComplete="off"
                value={tenant.email}
                onChange={(event) => setTenantField("email", event.target.value)}
                error={tenantErrors.email}
              />
              <DatePicker
                id="tenant-rented-from"
                label="Rented from"
                value={rentedFrom}
                onChange={(value) => {
                  setRentedFrom(value)
                  setRentedFromError(undefined)
                }}
                description="The day the house is rented to this tenant from."
                error={rentedFromError}
              />
            </div>
          )}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isRaising} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isRaising}>
              {isRaising && <Loader2Icon className="animate-spin" />}
              {approval ? "Send for approval" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
