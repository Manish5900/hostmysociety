"use client"

import Link from "next/link"
import { useState } from "react"
import { ActivityIcon, EllipsisVerticalIcon, UsersIcon } from "lucide-react"
import { SocietyStatusDialog } from "@/components/dashboard/societies/society-status-dialog"
import { buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SocietyStatus } from "@/lib/constants/config"
import { cn } from "@/lib/utils"

export type SocietyActionsTarget = { id: string; name: string; status: SocietyStatus }

type SocietyMoreActionsProps = {
  society: SocietyActionsTarget
  /** Classes for the ⋮ trigger button, so it matches the buttons next to it. */
  triggerClassName?: string
}

/**
 * "More" (⋮) menu: Manage admins (add, edit, resend invitations on the society page) and Change status.
 * Used in the table and the society page header.
 */
export function SocietyMoreActions({ society, triggerClassName }: SocietyMoreActionsProps) {
  // The dialog lives outside the dropdown, which unmounts its content when an item is clicked.
  const [statusOpen, setStatusOpen] = useState(false)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              aria-label={`More actions for ${society.name}`}
              className={cn(buttonVariants({ variant: "outline", size: "icon" }), "cursor-pointer", triggerClassName)}
            />
          }
        >
          <EllipsisVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem className="cursor-pointer" render={<Link href={`/societies/${society.id}#admins`} />}>
            <UsersIcon />
            Manage admins
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="cursor-pointer" onClick={() => setStatusOpen(true)}>
            <ActivityIcon />
            Change status
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SocietyStatusDialog society={society} open={statusOpen} onOpenChange={setStatusOpen} />
    </>
  )
}
