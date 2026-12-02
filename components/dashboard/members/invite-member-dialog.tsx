"use client"

import { useState } from "react"
import { useForm, useWatch, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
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
import { useInviteMember } from "@/hooks/api/useMembers"
import { ApiClientError } from "@/lib/api-client"
import { isHouseRole, USER_ROLE_LABELS, UserRole } from "@/lib/constants/roles"
import { inviteMemberSchema, type InviteMemberInput, type InviteMemberValues } from "@/lib/validations/member"

export type OwnerHouse = { block: string; houseNumber: string }

/** Full width, same height as the text inputs. */
const selectClass = "w-full [&_select]:h-10"

/** Residents get a block and house; admins, security and others don't. */
const hasHouse = (role?: string) => !!role && (isHouseRole(role) || role === UserRole.CommitteeMember)

export type InviteSociety = { id: string; name: string; blocks: string[]; adminSlotsLeft: number }

type InviteMemberDialogProps = {
  /** Societies the member can be invited to (active ones only). More than one shows a society picker. */
  societies: InviteSociety[]
  /** Society preselected when the modal opens. */
  defaultSocietyId?: string
  /** Roles the signed-in user may invite. */
  roles: readonly UserRole[]
  /** Set when an owner invites: the tenant always gets this house. */
  ownerHouse?: OwnerHouse
  /** Committee members and owners: the invite becomes a request; the account is created once approved. */
  needsApproval?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Modal to invite a member; they get an email with their own password.
 * Give it a new `key` each time it opens so the form starts blank.
 */
export function InviteMemberDialog({
  societies,
  defaultSocietyId,
  roles,
  ownerHouse,
  needsApproval = false,
  open,
  onOpenChange,
}: InviteMemberDialogProps) {
  const { inviteMember } = useInviteMember()
  const [societyId, setSocietyId] = useState(
    () => (societies.find((item) => item.id === defaultSocietyId) ?? (societies.length === 1 ? societies[0] : undefined))?.id ?? ""
  )
  const [societyError, setSocietyError] = useState<string>()
  const society = societies.find((item) => item.id === societyId)
  const pickSociety = societies.length > 1

  const blocks = society?.blocks ?? []
  const defaults: InviteMemberInput = {
    firstName: "",
    lastName: "",
    email: "",
    // A single allowed role (owner → tenant) is preselected.
    role: (roles.length === 1 ? roles[0] : "") as InviteMemberInput["role"],
    block: ownerHouse?.block ?? "",
    houseNumber: ownerHouse?.houseNumber ?? "",
  }

  const {
    control,
    register,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<InviteMemberInput, unknown, InviteMemberValues>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: defaults,
  })
  const role = useWatch({ control, name: "role" })
  const houseRequired = !!role && isHouseRole(role)
  const showHouse = !ownerHouse && hasHouse(role)

  // Validate the society too, even when the rest of the form is invalid.
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    if (!society) setSocietyError("Select a society")
    return handleSubmit(onSubmit)(event)
  }

  async function onSubmit(values: InviteMemberValues) {
    if (!society) return
    // Drop a house typed in before switching to a role without one.
    const payload = hasHouse(values.role) || ownerHouse ? values : { ...values, block: "", houseNumber: "" }
    try {
      const { message, emailSent } = await inviteMember({ societyId: society.id, values: payload })
      if (emailSent === false) toast.warning(message)
      else toast.success(message)
      onOpenChange(false)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0]) setError(path as Path<InviteMemberInput>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  const optional = houseRequired ? "" : " (optional)"

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{ownerHouse ? "Invite tenant" : "Invite member"}</DialogTitle>
            <DialogDescription>
              {ownerHouse
                ? `Sent to the admin and committee for approval. Once approved, your tenant joins ${ownerHouse.block}-${ownerHouse.houseNumber} and gets an email with their own password.`
                : needsApproval
                  ? "Sent to the admin and committee for approval. They get an email with their own password once it's approved."
                  : "They get an email with their own password to sign in."}
            </DialogDescription>
          </DialogHeader>

          {pickSociety && (
            <Field data-invalid={!!societyError}>
              <FieldLabel htmlFor="member-society">Society</FieldLabel>
              <NativeSelect
                id="member-society"
                className={selectClass}
                aria-invalid={!!societyError}
                value={societyId}
                onChange={(event) => {
                  const next = societies.find((item) => item.id === event.target.value)
                  setSocietyId(event.target.value)
                  // Admin can't stay selected for a society whose admin limit is reached.
                  if (role === UserRole.Admin && next && next.adminSlotsLeft <= 0) setValue("role", "" as InviteMemberInput["role"])
                  setSocietyError(undefined)
                  // Blocks differ per society.
                  setValue("block", "")
                }}
              >
                <NativeSelectOption value="" disabled>
                  Select a society
                </NativeSelectOption>
                {societies.map((item) => (
                  <NativeSelectOption key={item.id} value={item.id}>
                    {item.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {societyError && <FieldError>{societyError}</FieldError>}
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="member-firstName" label="First name" autoComplete="off" error={errors.firstName?.message} {...register("firstName")} />
            <FormField id="member-lastName" label="Last name" autoComplete="off" error={errors.lastName?.message} {...register("lastName")} />
          </div>
          <FormField id="member-email" label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />

          {!ownerHouse && (
            <Field data-invalid={!!errors.role}>
              <FieldLabel htmlFor="member-role">Role</FieldLabel>
              <NativeSelect id="member-role" className={selectClass} aria-invalid={!!errors.role} {...register("role")}>
                <NativeSelectOption value="" disabled>
                  Select a role
                </NativeSelectOption>
                {roles.map((value) => {
                  // The society's `adminAllowed` is used up.
                  const full = value === UserRole.Admin && !!society && society.adminSlotsLeft <= 0
                  return (
                    <NativeSelectOption key={value} value={value} disabled={full}>
                      {USER_ROLE_LABELS[value]}
                      {full ? " (limit reached)" : ""}
                    </NativeSelectOption>
                  )
                })}
              </NativeSelect>
              {errors.role && <FieldError>{errors.role.message}</FieldError>}
            </Field>
          )}

          {showHouse && (
            <div className="grid gap-4 sm:grid-cols-2">
              {blocks.length > 0 ? (
                <Field data-invalid={!!errors.block}>
                  <FieldLabel htmlFor="member-block">Block/Wing{optional}</FieldLabel>
                  <NativeSelect id="member-block" className={selectClass} aria-invalid={!!errors.block} {...register("block")}>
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
                <FormField id="member-block" label={`Block/Wing${optional}`} autoComplete="off" error={errors.block?.message} {...register("block")} />
              )}
              <FormField
                id="member-houseNumber"
                label={`House number${optional}`}
                autoComplete="off"
                placeholder="e.g. 204"
                error={errors.houseNumber?.message}
                {...register("houseNumber")}
              />
            </div>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              {needsApproval ? "Send for approval" : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
