"use client"

import { useState } from "react"
import { useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useRaiseRequest } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import { formatHouse, REQUEST_TYPE } from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import type { MemberListItem } from "@/lib/services/member.service"
import { personSchema, type PersonValues } from "@/lib/validations/request"

/** The member a removal or change is about. */
export type ChangeableMember = Pick<MemberListItem, "id" | "fullName" | "role" | "block" | "houseNumber">

type DialogProps = {
  member?: ChangeableMember
  /** Committee members and owners send a request; super admin and admin apply it straight away. */
  needsApproval: boolean
  onOpenChange: (open: boolean) => void
}

const roleWord = (member?: ChangeableMember) => (member?.role === UserRole.Owner ? "owner" : "tenant")
const houseOf = (member?: ChangeableMember) => formatHouse(member?.block, member?.houseNumber) || "their house"

/** Confirms removing an owner or tenant (deactivates the account), or sends that as a request. */
export function RemoveMemberDialog({ member, needsApproval, onOpenChange }: DialogProps) {
  const { raiseRequest, isRaising } = useRaiseRequest()
  const [note, setNote] = useState("")

  async function confirm() {
    if (!member) return
    try {
      const { message } = await raiseRequest({
        type: member.role === UserRole.Owner ? REQUEST_TYPE.REMOVE_OWNER : REQUEST_TYPE.REMOVE_TENANT,
        memberId: member.id,
        note: note.trim(),
      })
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Something went wrong")
    }
  }

  return (
    <AlertDialog open={!!member} onOpenChange={(open) => !isRaising && onOpenChange(open)}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>
            Remove {member?.fullName} as {roleWord(member)}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {needsApproval
              ? `A request is sent to the admin and committee. Once approved, ${member?.fullName}'s account is deactivated and removed from ${houseOf(member)}.`
              : `${member?.fullName}'s account is deactivated and removed from ${houseOf(member)}.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field>
          <FieldLabel htmlFor="remove-note">Note (optional)</FieldLabel>
          <Textarea
            id="remove-note"
            maxLength={200}
            placeholder="e.g. Moved out on 30 Nov"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel className="cursor-pointer" disabled={isRaising}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" className="cursor-pointer" disabled={isRaising} onClick={confirm}>
            {isRaising && <Loader2Icon className="animate-spin" />}
            {needsApproval ? "Send request" : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const empty: PersonValues = { firstName: "", lastName: "", email: "" }

/**
 * Replaces an owner or tenant with a new person for the same house: the new person is invited and the old account
 * deactivated. Sent as a request when it needs approval. Remount (new `key`) to start blank.
 */
export function ChangeMemberDialog({
  member,
  needsApproval,
  self = false,
  onOpenChange,
}: DialogProps & {
  /** An owner handing their own house to a new owner. */
  self?: boolean
}) {
  const { raiseRequest } = useRaiseRequest()
  const [note, setNote] = useState("")
  const {
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PersonValues>({ resolver: zodResolver(personSchema), defaultValues: empty })

  async function onSubmit(person: PersonValues) {
    if (!member) return
    try {
      const { message } = await raiseRequest({
        type: member.role === UserRole.Owner ? REQUEST_TYPE.CHANGE_OWNER : REQUEST_TYPE.CHANGE_TENANT,
        memberId: member.id,
        person,
        note: note.trim(),
      })
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        const field = path.replace(/^person\./, "") as Path<PersonValues>
        if (messages?.[0]) setError(field, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  return (
    <Dialog open={!!member} onOpenChange={(open) => !isSubmitting && onOpenChange(open)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Change {roleWord(member)} of {houseOf(member)}</DialogTitle>
            <DialogDescription>
              The new {roleWord(member)} gets an email with their own password and{" "}
              {self ? "your" : `${member?.fullName}'s`} account is deactivated
              {needsApproval ? ", once the request is approved" : ""}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="change-firstName" label="First name" autoComplete="off" error={errors.firstName?.message} {...register("firstName")} />
            <FormField id="change-lastName" label="Last name" autoComplete="off" error={errors.lastName?.message} {...register("lastName")} />
          </div>
          <FormField id="change-email" label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
          <Field>
            <FieldLabel htmlFor="change-note">Note (optional)</FieldLabel>
            <Textarea
              id="change-note"
              maxLength={200}
              placeholder="e.g. Flat sold on 1 Dec"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              {needsApproval ? "Send for approval" : `Change ${roleWord(member)}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
