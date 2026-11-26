import Link from "next/link"
import {
  ArrowRightIcon,
  BellIcon,
  CheckCircle2Icon,
  IndianRupeeIcon,
  SparklesIcon,
  WrenchIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklch,var(--primary)_28%,transparent),transparent)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
      />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-20 text-center sm:px-6 sm:pt-28">
        <Badge variant="outline" className="h-7 gap-2 bg-card/60 px-3 text-xs text-muted-foreground backdrop-blur">
          <SparklesIcon className="text-primary" />
          Modern management for housing societies
        </Badge>
        <h1 className="mx-auto mt-6 max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
          Run your society with{" "}
          <span className="bg-gradient-to-r from-primary to-fuchsia-500 bg-clip-text text-transparent">
            zero chaos
          </span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg">
          Maintenance billing, complaints, notices, visitors and amenities — one
          beautiful platform for committees and residents.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/signup" className={buttonVariants({ size: "lg", className: "h-11 px-5 text-base" })}>
            Start free <ArrowRightIcon />
          </Link>
          <a
            href="#features"
            className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 px-5 text-base" })}
          >
            See features
          </a>
        </div>

        {/* Product mockup */}
        <div className="relative mx-auto mt-16 max-w-4xl">
          <div className="rounded-2xl border bg-card/70 p-2 shadow-2xl shadow-primary/10 backdrop-blur">
            <div className="rounded-xl border bg-background p-5 text-left sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Sunrise Heights · Dashboard</p>
                  <p className="text-lg font-semibold">Good morning, Committee 👋</p>
                </div>
                <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  92% dues collected
                </Badge>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {[
                  { label: "Collected this month", value: "₹4,82,000", icon: IndianRupeeIcon },
                  { label: "Open complaints", value: "7", icon: WrenchIcon },
                  { label: "Pending approvals", value: "3", icon: BellIcon },
                ].map((s) => (
                  <Card key={s.label} size="sm">
                    <CardHeader>
                      <s.icon className="size-4 text-primary" />
                      <CardTitle className="mt-2 text-2xl tracking-tight">{s.value}</CardTitle>
                      <CardDescription className="text-xs">{s.label}</CardDescription>
                    </CardHeader>
                  </Card>
                ))}
              </div>
              <Card size="sm" className="mt-3"><CardContent className="flex h-28 items-end gap-2">
                {[40, 62, 48, 75, 58, 88, 70, 95, 82, 100, 78, 92].map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className="flex-1 rounded-t bg-gradient-to-t from-primary/30 to-primary"
                  />
                ))}
              </CardContent></Card>
            </div>
          </div>
          <div className="animate-float-slow absolute -left-4 top-24 hidden items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm shadow-lg lg:flex">
            <CheckCircle2Icon className="size-4 text-emerald-500" /> Flat B-204 paid ₹3,500
          </div>
          <div className="animate-float-slow absolute -right-4 bottom-16 hidden items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm shadow-lg [animation-delay:2s] lg:flex">
            <BellIcon className="size-4 text-primary" /> New notice posted
          </div>
        </div>
      </div>
    </section>
  )
}
