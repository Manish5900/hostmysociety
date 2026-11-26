"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRoundIcon, Loader2Icon } from "lucide-react"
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
  DialogTrigger,
} from "@/components/ui/dialog"
import { useChangePassword } from "@/hooks/api/useAuth"
import { ApiClientError } from "@/lib/api-client"
import { changePasswordSchema, type ChangePasswordValues } from "@/lib/validations/auth"

/** "Change password" button that opens a modal with the change-password form. Used by every role. */
export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false)
  const {
    register,
    reset,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  })

  function handleOpenChange(next: boolean) {
    if (isSubmitting) return // don't close mid-request
    setOpen(next)
    if (!next) reset() // start fresh next time it opens
  }

  const { changePassword } = useChangePassword()

  async function onSubmit(values: ChangePasswordValues) {
    try {
      await changePassword(values)
      toast.success("Password changed. Other devices have been signed out.")
      setOpen(false)
      reset()
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : "Something went wrong"
      if (error instanceof ApiClientError && error.fieldErrors?.currentPassword) {
        setError("currentPassword", { message })
        return
      }
      toast.error(message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button variant="outline" className="cursor-pointer" />}>
        <KeyRoundIcon />
        Change password
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Changing your password signs you out on every other device.</DialogDescription>
          </DialogHeader>
          <FormField
            id="currentPassword"
            label="Current password"
            type="password"
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            {...register("currentPassword")}
          />
          <FormField
            id="newPassword"
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.newPassword?.message}
            {...register("newPassword")}
          />
          <FormField
            id="confirmPassword"
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
          />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={isSubmitting} />}>Cancel</DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              Update password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
