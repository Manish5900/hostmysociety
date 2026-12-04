"use client"

import { Controller, useForm, useWatch, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { describeRequest } from "@/components/dashboard/requests/describe-request"
import { DatePicker } from "@/components/shared/date-picker"
import { missingBlockIndex, MoreHousesFields } from "@/components/shared/more-houses-fields"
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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { useEditRequest } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import {
  ADD_REQUEST_TYPES,
  CHANGE_REQUEST_TYPES,
  HOUSE_REQUEST_TYPES,
  OCCUPANCY,
  OCCUPANCY_LABELS,
  REQUEST_TYPE,
  REQUEST_TYPE_LABELS,
} from "@/lib/constants/requests"
import { canHaveHouses, isHouseRole, USER_ROLE_LABELS } from "@/lib/constants/roles"
import { toIsoDay } from "@/lib/format"
import type { RequestRow } from "@/lib/services/request.service"
import { editRequestSchema, type EditRequestInput, type EditRequestValues } from "@/lib/validations/request"

const selectClass = "w-full [&_select]:h-10"
const blankToUndefined = (value: string) => (value === "" ? undefined : value)
const isIn = (list: readonly string[], value: string) => list.includes(value)

/**
 * Edits a pending request; the fields shown depend on its type. Remount (new `key`) for each request.
 * The server re-checks everything and logs who edited it, when and what changed.
 */
export function EditRequestDialog({ request, onOpenChange }: { request: RequestRow; onOpenChange: (open: boolean) => void }) {
  const { editRequest } = useEditRequest()
  const type = request.type
  const isHouseRequest = isIn(HOUSE_REQUEST_TYPES, type)
  const isAdd = isIn(ADD_REQUEST_TYPES, type)
  const isChange = isIn(CHANGE_REQUEST_TYPES, type)
  const isOccupancy = type === REQUEST_TYPE.OCCUPANCY_CHANGE
  const memberRole = request.role
  // House requests always have houses; adds of owners/tenants (required) and committee/admins (optional).
  const showHouses = isHouseRequest || (isAdd && !!memberRole && canHaveHouses(memberRole))
  const housesRequired = isHouseRequest || (isAdd && !!memberRole && isHouseRole(memberRole))
  const allowMoreHouses = showHouses && type !== REQUEST_TYPE.HOUSE_CHANGE
  const blocks = request.society?.blocks ?? []
  const [first, ...rest] = request.houses

  const {
    control,
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EditRequestInput, unknown, EditRequestValues>({
    resolver: zodResolver(editRequestSchema),
    defaultValues: {
      block: first?.block ?? "",
      houseNumber: first?.houseNumber ?? undefined,
      moreHouses: rest.map((house) => ({ block: house.block ?? "", houseNumber: house.houseNumber })),
      person: isAdd || isChange ? (request.person ?? { firstName: "", lastName: "", email: "" }) : undefined,
      transferDate: request.transferDate ? toIsoDay(request.transferDate) : undefined,
      occupancy: request.occupancy ?? undefined,
      tenant: isOccupancy && request.person ? request.person : undefined,
      rentedFrom: request.rentedFrom ? toIsoDay(request.rentedFrom) : undefined,
      note: request.note ?? "",
    },
  })
  const occupancy = useWatch({ control, name: "occupancy" })
  const rented = isOccupancy && occupancy === OCCUPANCY.RENTED

  async function onSubmit(values: EditRequestValues) {
    if (showHouses) {
      if (blocks.length && values.houseNumber && !values.block) {
        setError("block", { message: "Select a block/wing" }, { shouldFocus: true })
        return
      }
      const missing = missingBlockIndex(blocks, values.moreHouses)
      if (missing >= 0) {
        setError(`moreHouses.${missing}.block`, { message: "Select a block/wing" }, { shouldFocus: true })
        return
      }
    }
    if (rented && !values.tenant?.email) {
      setError("tenant.email", { message: "Enter the tenant's email" }, { shouldFocus: true })
      return
    }
    if (rented && !values.rentedFrom) {
      setError("rentedFrom", { message: "Pick the date it's rented from" })
      return
    }
    // Send only what this request type uses.
    const payload: EditRequestInput = {
      note: values.note,
      moreHouses: allowMoreHouses ? values.moreHouses : [],
      ...(showHouses ? { block: values.block, houseNumber: values.houseNumber } : {}),
      ...(isAdd || isChange ? { person: values.person } : {}),
      ...(type === REQUEST_TYPE.CHANGE_OWNER ? { transferDate: values.transferDate } : {}),
      ...(isOccupancy
        ? {
            occupancy: values.occupancy,
            tenant: rented ? values.tenant : undefined,
            rentedFrom: rented ? values.rentedFrom : undefined,
          }
        : {}),
    }
    try {
      const { message } = await editRequest({ requestId: request.id, values: payload })
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (!messages?.[0]) continue
        // Email clashes come back as `email`; they belong to the person / tenant fields here.
        const field = path === "email" ? (isOccupancy ? "tenant.email" : "person.email") : path === "tenant" ? "tenant.email" : path
        setError(field as Path<EditRequestInput>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  const personErrors = errors.person
  const tenantErrors = errors.tenant

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Edit {REQUEST_TYPE_LABELS[type].toLowerCase()} request</DialogTitle>
            <DialogDescription>
              {describeRequest(request).summary}. Changes are checked again and recorded in the request&apos;s history.
            </DialogDescription>
          </DialogHeader>

          {/* Person: the new member (adds) or the new owner / tenant (changes). */}
          {(isAdd || isChange) && (
            <div className="grid gap-3">
              <p className="text-sm font-medium">
                {isChange
                  ? type === REQUEST_TYPE.CHANGE_OWNER
                    ? "New owner"
                    : "New tenant"
                  : `New ${memberRole ? USER_ROLE_LABELS[memberRole].toLowerCase() : "member"}`}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="edit-firstName" label="First name" autoComplete="off" error={personErrors?.firstName?.message} {...register("person.firstName")} />
                <FormField id="edit-lastName" label="Last name" autoComplete="off" error={personErrors?.lastName?.message} {...register("person.lastName")} />
              </div>
              <FormField id="edit-email" label="Email" type="email" autoComplete="off" error={personErrors?.email?.message} {...register("person.email")} />
            </div>
          )}

          {showHouses && (
            <div className="grid gap-3">
              <div className="grid gap-4 sm:grid-cols-2">
                {blocks.length > 0 ? (
                  <Field data-invalid={!!errors.block}>
                    <FieldLabel htmlFor="edit-block">Block/Wing</FieldLabel>
                    <NativeSelect id="edit-block" className={selectClass} aria-invalid={!!errors.block} {...register("block")}>
                      <NativeSelectOption value="">Select</NativeSelectOption>
                      {blocks.map((block) => (
                        <NativeSelectOption key={block} value={block}>
                          {block}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    {errors.block && <FieldError>{errors.block.message}</FieldError>}
                  </Field>
                ) : (
                  <FormField id="edit-block" label="Block/Wing (optional)" autoComplete="off" error={errors.block?.message} {...register("block")} />
                )}
                <FormField
                  id="edit-houseNumber"
                  label={housesRequired ? "House number" : "House number (optional)"}
                  autoComplete="off"
                  placeholder="e.g. 204"
                  error={errors.houseNumber?.message}
                  {...register("houseNumber", { setValueAs: blankToUndefined })}
                />
              </div>
              {allowMoreHouses && (
                <MoreHousesFields
                  control={control}
                  register={register}
                  errors={errors}
                  blocks={blocks}
                  idPrefix="edit-house"
                  disabled={isSubmitting}
                />
              )}
            </div>
          )}

          {type === REQUEST_TYPE.CHANGE_OWNER && (
            <Controller
              control={control}
              name="transferDate"
              render={({ field }) => (
                <DatePicker
                  id="edit-transfer-date"
                  label="Ownership transferred on"
                  value={field.value ?? ""}
                  onChange={(value) => field.onChange(value || undefined)}
                  max={new Date()}
                  description="The day ownership was legally transferred to the new owner."
                  error={errors.transferDate?.message}
                />
              )}
            />
          )}

          {isOccupancy && (
            <>
              <Field data-invalid={!!errors.occupancy}>
                <FieldLabel htmlFor="edit-occupancy">Occupancy</FieldLabel>
                <NativeSelect id="edit-occupancy" className={selectClass} aria-invalid={!!errors.occupancy} {...register("occupancy")}>
                  {Object.values(OCCUPANCY).map((value) => (
                    <NativeSelectOption key={value} value={value}>
                      {OCCUPANCY_LABELS[value]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {errors.occupancy && <FieldError>{errors.occupancy.message}</FieldError>}
              </Field>
              {rented && (
                <div className="grid gap-3 rounded-lg border p-3">
                  <p className="text-sm font-medium">Tenant</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="edit-tenant-firstName" label="First name" autoComplete="off" error={tenantErrors?.firstName?.message} {...register("tenant.firstName")} />
                    <FormField id="edit-tenant-lastName" label="Last name" autoComplete="off" error={tenantErrors?.lastName?.message} {...register("tenant.lastName")} />
                  </div>
                  <FormField id="edit-tenant-email" label="Email" type="email" autoComplete="off" error={tenantErrors?.email?.message} {...register("tenant.email")} />
                  <Controller
                    control={control}
                    name="rentedFrom"
                    render={({ field }) => (
                      <DatePicker
                        id="edit-rented-from"
                        label="Rented from"
                        value={field.value ?? ""}
                        onChange={(value) => field.onChange(value || undefined)}
                        description="The day the house is rented to this tenant from."
                        error={errors.rentedFrom?.message}
                      />
                    )}
                  />
                </div>
              )}
            </>
          )}

          <Field data-invalid={!!errors.note}>
            <FieldLabel htmlFor="edit-note">Note (optional)</FieldLabel>
            <Textarea id="edit-note" maxLength={200} {...register("note")} />
            {errors.note && <FieldError>{errors.note.message}</FieldError>}
          </Field>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
