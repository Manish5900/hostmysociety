import { Badge } from "@/components/ui/badge"
import { ADMIN_STATUS_LABELS, SOCIETY_STATUS_LABELS, type AdminStatus, type SocietyStatus } from "@/lib/constants/config"
import { cn } from "@/lib/utils"

/** Text + background colour per status: green = active, grey = inactive, amber = waiting for the first admin sign-in. */
const STATUS_CLASSES: Record<SocietyStatus, string> = {
  active: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  inactive: "border-border bg-transparent text-muted-foreground",
  invited: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
}

/** Coloured dot for a status, e.g. next to a select. */
export function SocietyStatusDot({ status, className }: { status: SocietyStatus; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", STATUS_CLASSES[status], "bg-current", className)}
    />
  )
}

/** Society status shown everywhere in the dashboard. */
export function SocietyStatusBadge({ status, className }: { status: SocietyStatus; className?: string }) {
  return (
    <Badge variant={status === "inactive" ? "outline" : "secondary"} className={cn(STATUS_CLASSES[status], className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {SOCIETY_STATUS_LABELS[status]}
    </Badge>
  )
}

const ADMIN_STATUS_CLASSES: Record<AdminStatus, string> = {
  active: STATUS_CLASSES.active,
  pending: STATUS_CLASSES.invited,
  email_failed: "bg-destructive/10 text-destructive dark:bg-destructive/20",
  inactive: STATUS_CLASSES.inactive,
}

/** Admin status: green = signed in, amber = invitation not used yet, red = email failed, grey = deactivated. */
export function AdminStatusBadge({ status, className }: { status: AdminStatus; className?: string }) {
  return (
    <Badge variant={status === "inactive" ? "outline" : "secondary"} className={cn(ADMIN_STATUS_CLASSES[status], className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {ADMIN_STATUS_LABELS[status]}
    </Badge>
  )
}
