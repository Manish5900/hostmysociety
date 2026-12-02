import { BadgeCheckIcon, ClockIcon, XCircleIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { REQUEST_STATUS_LABELS, type RequestStatus } from "@/lib/constants/requests"
import { cn } from "@/lib/utils"

const CLASSES: Record<RequestStatus, string> = {
  approved: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  pending: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  rejected: "bg-destructive/10 text-destructive dark:bg-destructive/20",
}

const ICONS = { approved: BadgeCheckIcon, pending: ClockIcon, rejected: XCircleIcon }

/** Approved (green), Pending (amber) or Rejected (red). `label` overrides the text, e.g. "Verified" for a house. */
export function RequestStatusBadge({
  status,
  label,
  className,
}: {
  status: RequestStatus
  label?: string
  className?: string
}) {
  const Icon = ICONS[status]
  return (
    <Badge variant="secondary" className={cn(CLASSES[status], className)}>
      <Icon />
      {label ?? REQUEST_STATUS_LABELS[status]}
    </Badge>
  )
}
