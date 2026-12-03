"use client"

import { useState } from "react"
import Link from "next/link"
import { ClockIcon, MailCheckIcon, ShieldCheckIcon } from "lucide-react"
import { AuthShell } from "@/components/auth/auth-shell"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { formatHouse } from "@/lib/constants/requests"
import { USER_ROLE_LABELS } from "@/lib/constants/roles"
import { payloadHouses } from "@/lib/houses"
import { cn } from "@/lib/utils"
import type { JoinSocietyValues } from "@/lib/validations/join"
import { JoinForm } from "./join-form"

type JoinCardProps = { code: string; societyName: string; blocks: string[] }

/** Join form, swapped for an animated "sent" screen once the request is created. */
export function JoinCard({ code, societyName, blocks }: JoinCardProps) {
  const [sent, setSent] = useState<JoinSocietyValues>()

  if (sent) {
    return (
      <AuthShell title="Request sent!" description={`Your details are with ${societyName} for approval.`}>
        <JoinSuccess values={sent} />
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={`Join ${societyName}`}
      description="Owners and tenants: fill in your details. You'll get your sign-in details by email once the society approves."
    >
      <JoinForm code={code} blocks={blocks} onDone={setSent} />
    </AuthShell>
  )
}

const NEXT_STEPS = [
  { icon: ShieldCheckIcon, text: "The society admin or committee reviews your details." },
  { icon: MailCheckIcon, text: "Once approved, you get an email with your sign-in details." },
  { icon: ClockIcon, text: "Sign in and set your own password." },
]

function JoinSuccess({ values }: { values: JoinSocietyValues }) {
  const houses = payloadHouses(values).map((house) => formatHouse(house.block, house.houseNumber))

  return (
    <div className="grid gap-6">
      {/* Animated check: circle pops in, tick draws, rings ripple out. */}
      <div className="relative mx-auto grid size-24 place-items-center" aria-hidden>
        <span className="absolute inset-0 animate-success-ripple rounded-full bg-primary/25" />
        <span className="absolute inset-0 animate-success-ripple rounded-full bg-primary/20 [animation-delay:400ms]" />
        <span className="relative grid size-20 animate-success-pop place-items-center rounded-full bg-primary shadow-lg shadow-primary/30">
          <svg viewBox="0 0 24 24" className="size-10 text-primary-foreground" fill="none">
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-success-check [stroke-dasharray:24] [stroke-dashoffset:24]"
            />
          </svg>
        </span>
      </div>

      <div className="animate-success-fade-up rounded-lg border bg-muted/40 p-4 [animation-delay:500ms]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-medium">
              {values.firstName} {values.lastName}
            </div>
            <div className="truncate text-sm text-muted-foreground">{values.email}</div>
          </div>
          <Badge variant="secondary">{USER_ROLE_LABELS[values.role]}</Badge>
        </div>
        <Separator className="my-3" />
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{houses.length > 1 ? "Houses" : "House"}</span>
          <span className="text-right font-medium tabular-nums">{houses.join(", ")}</span>
        </div>
      </div>

      <ol className="grid animate-success-fade-up gap-3 [animation-delay:650ms]">
        {NEXT_STEPS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3 text-sm text-muted-foreground">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <Icon className="size-3.5" />
            </span>
            <span className="pt-1">{text}</span>
          </li>
        ))}
      </ol>

      <Link
        href="/signin"
        className={cn(buttonVariants({ size: "lg" }), "h-10 w-full animate-success-fade-up text-sm [animation-delay:800ms]")}
      >
        Back to sign in
      </Link>
    </div>
  )
}
