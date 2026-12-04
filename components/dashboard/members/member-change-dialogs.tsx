"use client"

import { useState } from "react"
import { useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { DatePicker } from "@/components/shared/date-picker"
import { defaultHouseKey, HouseSelect } from "@/components/shared/house-select"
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
import { findHouse, parseHouseKey, type HouseRef } from "@/lib/houses"
import type { MemberListItem } from "@/lib/services/member.service"
import { personSchema, type PersonValues } from "@/lib/validations/request"

/** The member a removal or change is about; `house` fixes which of their houses (else picked when they have several). */
export type ChangeableMember = Pick<MemberListItem, "id" | "fullName" | "role" | "houses"> & { house?: HouseRef }

type DialogProps = {
  member?: ChangeableMember
  /** Committee members and owners send a request; super admin and admin apply it straight away. */
  needsApproval: boolean
  onOpenChange: (open: boolean) => void
}

const roleWord = (member?: ChangeableMember) => (member?.role === UserRole.Owner ? "owner" : "tenant")

/** Which house the dialog acts on: fixed, the only one, or picked from a select. */
function useHouseChoice(member?: ChangeableMember) {
  const houses = member?.houses ?? []
  const [key, setKey] = useState(() => defaultHouseKey(houses, member?.house))
  const [error, setError] = useState<string>()
  const house = key ? (findHouse(houses, parseHouseKey(key)) ?? parseHouseKey(key)) : undefined
  return {
    house,
    label: house ? formatHouse(house.block, house.houseNumber) : houses.length ? "the selected house" : "their house",
    /** No house fixed and several to choose from. */
    picker:
      !member?.house && houses.length > 1 ? (
        <HouseSelect
          id="change-house"
          houses={houses}
          value={key}
          onChange={(next) => {
            setKey(next)
            setError(undefined)
          }}
          error={error}
        />
      ) : null,
    /** Payload value, or false (and an error shown) when one still has to be picked. */
    validate(): { block: string; houseNumber: string } | undefined | false {
      if (houses.length > 1 && !house) {
        setError("Select a house")
        return false
      }
      return house ? { block: house.block ?? "", houseNumber: house.houseNumber } : undefined
    },
  }
}

const othersNote = (member?: ChangeableMember) =>
  (member?.houses.length ?? 0) > 1 ? " Their other houses stay as they are." : " Their account is deactivated."

/** Confirms removing an owner or tenant (deactivates the account), or sends that as a request. */
export function RemoveMemberDialog({ member, needsApproval, onOpenChange }: DialogProps) {
  const { raiseRequest, isRaising } = useRaiseRequest()
  const [note, setNote] = useState("")
  const choice = useHouseChoice(member)

  async function confirm() {
    if (!member) return
    const house = choice.validate()
    if (house === false) return
    try {
      const { message } = await raiseRequest({
        type: member.role === UserRole.Owner ? REQUEST_TYPE.REMOVE_OWNER : REQUEST_TYPE.REMOVE_TENANT,
        memberId: member.id,
        house,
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
              ? `A request is sent to the admin and committee. Once approved, ${member?.fullName} is removed from ${choice.label}.`
              : `${member?.fullName} is removed from ${choice.label}.`}
            {othersNote(member)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {choice.picker}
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
 * Replaces an owner or tenant of one house with a new person: the house goes to the new person (added to their
 * account if they already have one here, else they're invited) and the old member is removed from it.
 * Sent as a request when it needs approval. Remount (new `key`) to start blank.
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
  const choice = useHouseChoice(member)
  // Change owner: the day ownership was legally transferred (required).
  const isOwnerChange = member?.role === UserRole.Owner
  const [transferDate, setTransferDate] = useState("")
  const [transferError, setTransferError] = useState<string>()
  const {
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PersonValues>({ resolver: zodResolver(personSchema), defaultValues: empty })

  async function onSubmit(person: PersonValues) {
    if (!member) return
    const house = choice.validate()
    if (house === false) return
    if (isOwnerChange && !transferDate) {
      setTransferError("Pick the date ownership was transferred")
      return
    }
    try {
      const { message } = await raiseRequest({
        type: member.role === UserRole.Owner ? REQUEST_TYPE.CHANGE_OWNER : REQUEST_TYPE.CHANGE_TENANT,
        memberId: member.id,
        house,
        transferDate: isOwnerChange ? transferDate : undefined,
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
        if (path === "transferDate") {
          setTransferError(messages?.[0])
          continue
        }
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
            <DialogTitle>Change {roleWord(member)} of {choice.label}</DialogTitle>
            <DialogDescription>
              The new {roleWord(member)} gets the house (and an email with their own password if they&apos;re new here),
              and {self ? "you are" : `${member?.fullName} is`} removed from it
              {needsApproval ? " once the request is approved" : ""}.
              {member?.house && !self
                ? // Opened for one house (e.g. from the house page): we don't know their other houses here.
                  " Their other houses stay as they are; an owner or tenant with no house left is deactivated (staff stay)."
                : (member?.houses.length ?? 0) > 1
                  ? ` ${self ? "Your" : "Their"} other houses stay as they are.`
                  : ` ${self ? "Your" : "Their"} account is deactivated.`}
            </DialogDescription>
          </DialogHeader>
          {choice.picker}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="change-firstName" label="First name" autoComplete="off" error={errors.firstName?.message} {...register("firstName")} />
            <FormField id="change-lastName" label="Last name" autoComplete="off" error={errors.lastName?.message} {...register("lastName")} />
          </div>
          <FormField id="change-email" label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
          {isOwnerChange && (
            <DatePicker
              id="change-transfer-date"
              label="Ownership transferred on"
              value={transferDate}
              onChange={(value) => {
                setTransferDate(value)
                setTransferError(undefined)
              }}
              max={new Date()}
              description="The day ownership was legally transferred to the new owner."
              error={transferError}
            />
          )}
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
