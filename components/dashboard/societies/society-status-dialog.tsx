"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { SocietyStatusBadge, SocietyStatusDot } from "@/components/dashboard/societies/society-status-badge"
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { useUpdateSocietyStatus } from "@/hooks/api/useSociety"
import { ApiClientError } from "@/lib/api-client"
import {
  MANUAL_SOCIETY_STATUSES,
  SOCIETY_STATUS_LABELS,
  type ManualSocietyStatus,
  type SocietyStatus,
} from "@/lib/constants/config"

type SocietyStatusDialogProps = {
  society: { id: string; name: string; status: SocietyStatus }
  open: boolean
  onOpenChange: (open: boolean) => void
}

const HINTS: Record<ManualSocietyStatus, string> = {
  active: "The society is live. Its onboarding is marked complete.",
  inactive: "The society stays in the list but is marked as inactive and new residents can't sign up.",
}

const ALL_STATUSES = Object.keys(SOCIETY_STATUS_LABELS) as SocietyStatus[]
const isManual = (status: SocietyStatus): status is ManualSocietyStatus =>
  (MANUAL_SOCIETY_STATUSES as readonly SocietyStatus[]).includes(status)

/** Modal to change a society's status. Invitation statuses are listed but only the system can set them. */
export function SocietyStatusDialog({ society, open, onOpenChange }: SocietyStatusDialogProps) {
  const router = useRouter()
  const { updateSocietyStatus, isUpdating: saving } = useUpdateSocietyStatus(society.id)
  const current = society.status
  const [selected, setSelected] = useState<SocietyStatus>(current)

  function handleOpenChange(next: boolean) {
    if (saving) return
    if (next) setSelected(current)
    onOpenChange(next)
  }

  async function save() {
    if (!isManual(selected)) return
    try {
      await updateSocietyStatus(selected)
      router.refresh()
      toast.success(`${society.name} is now ${SOCIETY_STATUS_LABELS[selected].toLowerCase()}`)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Something went wrong")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change status</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-1.5">
            {society.name} is currently
            <SocietyStatusBadge status={society.status} />
          </DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel htmlFor="society-status">Status</FieldLabel>
          {/* Native select: options open as the browser's own list. The dot shows the selected status' colour. */}
          <div className="relative">
            <SocietyStatusDot
              status={selected}
              className="pointer-events-none absolute top-1/2 left-3 z-10 -translate-y-1/2"
            />
            <NativeSelect
              id="society-status"
              className="w-full [&>select]:h-10 [&>select]:cursor-pointer [&>select]:pl-8"
              value={selected}
              onChange={(event) => setSelected(event.target.value as SocietyStatus)}
            >
              {ALL_STATUSES.map((status) => (
                <NativeSelectOption key={status} value={status} disabled={!isManual(status)}>
                  {SOCIETY_STATUS_LABELS[status]}
                  {!isManual(status) && " (automatic)"}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <FieldDescription>
            {isManual(selected)
              ? HINTS[selected]
              : "Invitation statuses are set automatically when invitations are sent."}
          </FieldDescription>
        </Field>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="cursor-pointer" disabled={saving} />}>Cancel</DialogClose>
          <Button
            className="cursor-pointer"
            disabled={saving || selected === current || !isManual(selected)}
            onClick={save}
          >
            {saving && <Loader2Icon className="animate-spin" />}
            Update
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
