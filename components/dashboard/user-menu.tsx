"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { ChevronsUpDownIcon, LifeBuoyIcon, Loader2Icon, LogOutIcon, SettingsIcon } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useSignOut } from "@/hooks/api/useAuth"

export type HeaderUser = { firstName: string; lastName: string; fullName: string; email: string; roleLabel: string }

export const initials = (user: Pick<HeaderUser, "firstName" | "lastName">) =>
  `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase()

export function UserMenu({ user }: { user: HeaderUser }) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  // Lives outside the dropdown, which unmounts its content when an item is clicked.
  const [confirmOpen, setConfirmOpen] = useState(false)

  const { signOut: requestSignOut } = useSignOut()

  async function signOut() {
    setSigningOut(true)
    try {
      await requestSignOut()
      // With cacheComponents, Next keeps this layout mounted (hidden) after navigating away and restores
      // its state on the next visit. Reset it now so the next sign-in doesn't show this dialog still loading.
      setConfirmOpen(false)
      setSigningOut(false)
      router.replace("/signin")
      router.refresh()
    } catch {
      toast.error("Could not sign out. Please try again.")
      setSigningOut(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" className="h-auto gap-2 p-1 cursor-pointer" />}>
          <Avatar className="size-8">
            <AvatarFallback>{initials(user)}</AvatarFallback>
          </Avatar>
          <div className="hidden text-left leading-tight sm:grid">
            <span className="max-w-[20ch] truncate text-sm font-medium" title={user.fullName}>
              {user.fullName}
            </span>
            <span className="truncate text-xs text-muted-foreground -mt-0.5">{user.roleLabel}</span>
          </div>
          <ChevronsUpDownIcon className="hidden text-muted-foreground sm:block" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-foreground">
              <div className="grid leading-tight">
                <span className="max-w-[20ch] truncate text-sm font-medium">{user.fullName}</span>
                <span className="max-w-[30ch] truncate text-xs font-normal text-muted-foreground -mt-0.5">{user.email}</span>
              </div>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem render={<Link href="/settings" />} className="cursor-pointer">
              <SettingsIcon />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/help" />} className="cursor-pointer">
              <LifeBuoyIcon />
              Help
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setConfirmOpen(true)} className="cursor-pointer">
            <LogOutIcon />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !signingOut && setConfirmOpen(open)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <LogOutIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Log out?</AlertDialogTitle>
            <AlertDialogDescription>You&apos;ll need to sign in again to access your dashboard.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={signingOut} className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={signingOut} onClick={signOut} className="cursor-pointer disabled:cursor-not-allowed">
              {signingOut && <Loader2Icon className="animate-spin" />}
              {signingOut ? "Logging out…" : "Log out"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
