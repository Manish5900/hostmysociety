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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { useRaiseRequest } from "@/hooks/api/useRequests"
import { ApiClientError } from "@/lib/api-client"
import { OCCUPANCY, OCCUPANCY_LABELS, REQUEST_TYPE, type Occupancy } from "@/lib/constants/requests"

type OccupancyDialogProps = {
  current: Occupancy | null
  /** Value of an open request, preselected. */
  pending?: Occupancy | null
  /** The owner whose house it is; leave out for the signed-in owner's own house. */
  owner?: { id: string; fullName: string; house: string }
  /** Committee members and owners send a request; super admin and admin apply it straight away. */
  needsApproval: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Modal to change who lives in an owner's house. Remount it (new `key`) to start fresh. */
export function OccupancyDialog({ current, pending, owner, needsApproval, open, onOpenChange }: OccupancyDialogProps) {
  const { raiseRequest, isRaising } = useRaiseRequest()
  const [occupancy, setOccupancy] = useState<string>(pending ?? "")
  const [error, setError] = useState<string>()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!occupancy) {
      setError("Select an occupancy")
      return
    }
    try {
      const { message } = await raiseRequest({
        type: REQUEST_TYPE.OCCUPANCY_CHANGE,
        occupancy: occupancy as Occupancy,
        memberId: owner?.id,
        note: "",
      })
      toast.success(message)
      onOpenChange(false)
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : "Something went wrong"
      setError(err instanceof ApiClientError ? (err.fieldErrors?.occupancy?.[0] ?? message) : message)
      toast.error(message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isRaising && onOpenChange(next)}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{owner ? `Occupancy of ${owner.house}` : "House occupancy"}</DialogTitle>
            <DialogDescription>
              {owner ? `Who lives in ${owner.fullName}'s house.` : "Who lives in your house."}
              {needsApproval && " Sent to the admin and committee for approval."}
            </DialogDescription>
          </DialogHeader>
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
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isRaising} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isRaising}>
              {isRaising && <Loader2Icon className="animate-spin" />}
              {needsApproval ? "Send for approval" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
