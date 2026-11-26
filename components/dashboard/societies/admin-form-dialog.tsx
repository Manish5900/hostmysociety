"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useForm, type Path } from "react-hook-form"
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
import { useAddSocietyAdmin, useUpdateSocietyAdmin } from "@/hooks/api/useSociety"
import { ApiClientError } from "@/lib/api-client"
import { societyAdminSchema, type SocietyAdminValues } from "@/lib/validations/admin"

type AdminFormDialogProps = {
  societyId: string
  /** Admin to edit; leave out to add a new one. */
  admin?: { id: string; firstName: string; lastName: string; email: string; status: string }
  open: boolean
  onOpenChange: (open: boolean) => void
}

const empty: SocietyAdminValues = { firstName: "", lastName: "", email: "" }

/** Modal to add an admin (sends an invitation) or edit an existing admin's name and email. */
export function AdminFormDialog({ societyId, admin, open, onOpenChange }: AdminFormDialogProps) {
  const router = useRouter()
  const isEdit = !!admin
  const { addAdmin } = useAddSocietyAdmin(societyId)
  const { updateAdmin } = useUpdateSocietyAdmin(societyId)
  const {
    register,
    reset,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SocietyAdminValues>({ resolver: zodResolver(societyAdminSchema), defaultValues: empty })

  // Start from the admin's details (edit) or a blank form (add) every time the modal opens.
  useEffect(() => {
    if (open) reset(admin ? { firstName: admin.firstName, lastName: admin.lastName, email: admin.email } : empty)
  }, [open, admin, reset])

  async function onSubmit(values: SocietyAdminValues) {
    try {
      const { message, emailSent } = isEdit ? await updateAdmin({ adminId: admin.id, values }) : await addAdmin(values)
      if (emailSent === false) toast.warning(message)
      else toast.success(message)
      onOpenChange(false)
      router.refresh()
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0]) setError(path as Path<SocietyAdminValues>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit admin" : "Add admin"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? admin.status === "pending"
                  ? "Changing the email sends a new invitation to the new address."
                  : "Changing the email changes the address they sign in with."
                : "They'll get an email with their own password to sign in."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="admin-firstName" label="First name" autoComplete="off" error={errors.firstName?.message} {...register("firstName")} />
            <FormField id="admin-lastName" label="Last name" autoComplete="off" error={errors.lastName?.message} {...register("lastName")} />
          </div>
          <FormField id="admin-email" label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              {isEdit ? "Update" : "Add & send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
