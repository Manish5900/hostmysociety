"use client"

import { CheckIcon, PencilIcon, PlusIcon, XIcon, type LucideIcon } from "lucide-react"
import { describeRequest } from "@/components/dashboard/requests/describe-request"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { formatDateTime, timeAgo } from "@/lib/format"
import { actorLabel, REQUEST_LOG_ACTION_LABELS, REQUEST_TYPE_LABELS, type RequestLogAction } from "@/lib/constants/requests"
import type { RequestRow } from "@/lib/services/request.service"
import { cn } from "@/lib/utils"

const ACTION_STYLE: Record<RequestLogAction, { icon: LucideIcon; className: string }> = {
  created: { icon: PlusIcon, className: "bg-muted text-muted-foreground" },
  updated: { icon: PencilIcon, className: "bg-muted text-muted-foreground" },
  edited: { icon: PencilIcon, className: "bg-primary/10 text-primary dark:bg-primary/20 dark:text-brand-900" },
  approved: { icon: CheckIcon, className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  rejected: { icon: XIcon, className: "bg-destructive/15 text-destructive" },
}

/** Timeline of who created, updated, approved or rejected a request, and when (IST). */
export function RequestHistoryDialog({ request, onOpenChange }: { request?: RequestRow; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={!!request} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{request && REQUEST_TYPE_LABELS[request.type]} · history</DialogTitle>
          <DialogDescription>{request && describeRequest(request).summary}</DialogDescription>
        </DialogHeader>
        <ol className="relative space-y-4 border-l pl-6">
          {request?.history.map((entry, index) => {
            const { icon: Icon, className } = ACTION_STYLE[entry.action]
            return (
              <li key={`${entry.at}-${index}`} className="relative">
                <span
                  className={cn(
                    "absolute top-0.5 -left-[2.1rem] flex size-6 items-center justify-center rounded-full ring-4 ring-background",
                    className
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <p className="text-sm font-medium">{REQUEST_LOG_ACTION_LABELS[entry.action]}</p>
                <p className="text-sm text-muted-foreground">
                  by {actorLabel(entry.name, entry.role)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(entry.at)} IST · {timeAgo(entry.at)}
                </p>
                {entry.reason && <p className="mt-1 text-sm">“{entry.reason}”</p>}
              </li>
            )
          })}
          {request && request.history.length === 0 && <li className="text-sm text-muted-foreground">No history recorded.</li>}
        </ol>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="cursor-pointer" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
