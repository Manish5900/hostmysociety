import {
  ArrowUpDownIcon,
  BugIcon,
  BuildingIcon,
  CarIcon,
  CheckCircle2Icon,
  CircleDotIcon,
  CircleSlashIcon,
  DropletIcon,
  HelpCircleIcon,
  Loader2Icon,
  ShieldIcon,
  SparklesIcon,
  SproutIcon,
  Trash2Icon,
  Volume2Icon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_STATUS_LABELS,
  type ComplaintCategory,
  type ComplaintPriority,
  type ComplaintStatus,
} from "@/lib/constants/complaints"
import { cn } from "@/lib/utils"

export const COMPLAINT_CATEGORY_ICONS: Record<ComplaintCategory, LucideIcon> = {
  water: DropletIcon,
  electricity: ZapIcon,
  lift: ArrowUpDownIcon,
  security: ShieldIcon,
  cleaning: SparklesIcon,
  garbage: Trash2Icon,
  plumbing: WrenchIcon,
  parking: CarIcon,
  noise: Volume2Icon,
  pest_control: BugIcon,
  garden: SproutIcon,
  common_area: BuildingIcon,
  maintenance: WrenchIcon,
  other: HelpCircleIcon,
}

const STATUS_STYLE: Record<ComplaintStatus, { icon: LucideIcon; className: string }> = {
  open: { icon: CircleDotIcon, className: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400" },
  in_progress: { icon: Loader2Icon, className: "bg-primary/10 text-primary dark:bg-primary/20 dark:text-brand-900" },
  resolved: { icon: CheckCircle2Icon, className: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" },
  closed: { icon: CircleSlashIcon, className: "bg-muted text-muted-foreground" },
}

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  const { icon: Icon, className } = STATUS_STYLE[status]
  return (
    <Badge variant="secondary" className={className}>
      <Icon />
      {COMPLAINT_STATUS_LABELS[status]}
    </Badge>
  )
}

const PRIORITY_STYLE: Record<ComplaintPriority, string> = {
  low: "text-muted-foreground",
  medium: "text-amber-700 dark:text-amber-400",
  high: "text-destructive",
}

export function ComplaintPriorityBadge({ priority, className }: { priority: ComplaintPriority; className?: string }) {
  return (
    <Badge variant="outline" className={cn(PRIORITY_STYLE[priority], className)}>
      {COMPLAINT_PRIORITY_LABELS[priority]}
    </Badge>
  )
}
