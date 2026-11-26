"use client"

import Link from "next/link"
import { EyeIcon, PencilIcon } from "lucide-react"
import { SocietyMoreActions, type SocietyActionsTarget } from "@/components/dashboard/societies/society-more-actions"
import { buttonVariants } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

// Soft tinted square icon buttons in the theme's primary colour.
const actionButton = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "size-8 rounded-md border-transparent bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary aria-expanded:bg-primary/20",
  "[&_svg:not([class*='size-'])]:size-4"
)

/** Edit and view buttons plus the "more" menu for one row of the societies table. */
export function SocietyRowActions({ society }: { society: SocietyActionsTarget }) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <Tooltip>
        <TooltipTrigger
          render={
            <Link
              href={`/societies/edit/${society.id}?from=list`}
              aria-label={`Edit ${society.name}`}
              className={actionButton}
            />
          }
        >
          <PencilIcon />
        </TooltipTrigger>
        <TooltipContent>Edit</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={<Link href={`/societies/${society.id}`} aria-label={`View ${society.name}`} className={actionButton} />}
        >
          <EyeIcon />
        </TooltipTrigger>
        <TooltipContent>View</TooltipContent>
      </Tooltip>

      <SocietyMoreActions society={society} triggerClassName={actionButton} />
    </div>
  )
}
