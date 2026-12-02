"use client"

import { formatDateTime, timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

/**
 * Date and time with how long ago underneath: "2 Dec, 3:23 PM" / "10 minutes ago".
 * Always in IST. "… ago" can move on between the server render and hydration, so that warning is suppressed.
 */
export function DateTime({ value, className }: { value: string | Date; className?: string }) {
  const label = formatDateTime(value)
  return (
    <time dateTime={new Date(value).toISOString()} title={`${label} IST`} className={cn("block", className)}>
      <span className="block whitespace-nowrap text-muted-foreground">{label}</span>
      <span className="block text-xs font-normal text-muted-foreground/80" suppressHydrationWarning>
        {timeAgo(value)}
      </span>
    </time>
  )
}
