"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, MailIcon, PencilIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { AdminFormDialog } from "@/components/dashboard/societies/admin-form-dialog"
import { AdminStatusBadge } from "@/components/dashboard/societies/society-status-badge"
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
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useResendAdminInvitation } from "@/hooks/api/useSociety"
import { ApiClientError } from "@/lib/api-client"
import { ADMIN_STATUS } from "@/lib/constants/config"
import type { SocietyAdmin } from "@/lib/society"
import { cn } from "@/lib/utils"

// Same soft tinted icon buttons as the societies table.
const actionButton = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "size-8 cursor-pointer rounded-md bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary disabled:cursor-not-allowed",
  "[&_svg:not([class*='size-'])]:size-4"
)

type SocietyAdminsCardProps = {
  societyId: string
  admins: SocietyAdmin[]
  /** False for an inactive society: admins can't be added or re-invited. */
  canInvite: boolean
  /** The society's `adminAllowed`: most active admins it may have. */
  adminLimit: number
  /** Society admins viewing their own society: list only, no add / edit / resend. */
  readOnly?: boolean
}

/** Admins of a society with add, edit and resend invitation (or just the list with `readOnly`). */
export function SocietyAdminsCard({ societyId, admins, canInvite, adminLimit, readOnly = false }: SocietyAdminsCardProps) {
  const router = useRouter()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SocietyAdmin>()
  const [resending, setResending] = useState<SocietyAdmin>()
  const { resendInvitation, isResending } = useResendAdminInvitation(societyId)
  // Deactivated admins don't take a slot.
  const activeAdmins = admins.filter((admin) => admin.status !== ADMIN_STATUS.INACTIVE).length
  const limitReached = activeAdmins >= adminLimit

  function openForm(admin?: SocietyAdmin) {
    setEditing(admin)
    setFormOpen(true)
  }

  async function confirmResend() {
    if (!resending) return
    try {
      const { message } = await resendInvitation(resending.id)
      toast.success(message)
      setResending(undefined)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Something went wrong")
    }
  }

  return (
    <Card id="admins" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Admins</CardTitle>
        <CardDescription>
          {readOnly ? (
            <>
              {activeAdmins} of {adminLimit} admins. To add an admin, invite them from the Members page.
            </>
          ) : (
            <>
              {activeAdmins} of {adminLimit} admins. Invitations are sent per admin. Pending admins haven&apos;t signed in yet; resend
              if they lost the email or it failed.
            </>
          )}
        </CardDescription>
        {!readOnly && (
        <CardAction>
          <Tooltip>
            <TooltipTrigger render={<span className="inline-flex" />}>
              <Button
                variant="outline"
                className="cursor-pointer"
                disabled={!canInvite || limitReached}
                onClick={() => openForm()}
              >
                <PlusIcon />
                Add admin
              </Button>
            </TooltipTrigger>
            {limitReached && <TooltipContent>This society already has {adminLimit} admins, the most allowed</TooltipContent>}
          </Tooltip>
        </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {admins.length === 0 ? (
          <p className="text-sm text-muted-foreground">No admins yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                {!readOnly && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {admins.map((admin) => {
                const canResend =
                  canInvite && (admin.status === ADMIN_STATUS.PENDING || admin.status === ADMIN_STATUS.EMAIL_FAILED)
                return (
                  <TableRow key={admin.id}>
                    <TableCell className="font-medium">{admin.fullName}</TableCell>
                    <TableCell className="text-muted-foreground">{admin.email}</TableCell>
                    <TableCell>
                      <AdminStatusBadge status={admin.status} />
                    </TableCell>
                    {!readOnly && (
                    <TableCell>
                      <div className="flex justify-end gap-1.5">
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                aria-label={`Edit ${admin.fullName}`}
                                className={actionButton}
                                onClick={() => openForm(admin)}
                              />
                            }
                          >
                            <PencilIcon />
                          </TooltipTrigger>
                          <TooltipContent>Edit</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                aria-label={`Resend invitation to ${admin.fullName}`}
                                className={actionButton}
                                disabled={!canResend}
                                onClick={() => setResending(admin)}
                              />
                            }
                          >
                            <MailIcon />
                          </TooltipTrigger>
                          <TooltipContent>
                            {canResend ? "Resend invitation" : "Only for admins who haven't signed in yet"}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {!readOnly && <AdminFormDialog societyId={societyId} admin={editing} open={formOpen} onOpenChange={setFormOpen} />}

      <AlertDialog open={!!resending} onOpenChange={(open) => !isResending && !open && setResending(undefined)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Resend invitation to {resending?.fullName}?</AlertDialogTitle>
            <AlertDialogDescription>
              A new password is emailed to {resending?.email}. The previously sent password stops working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={isResending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction className="cursor-pointer" disabled={isResending} onClick={confirmResend}>
              {isResending && <Loader2Icon className="animate-spin" />}
              Resend
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
