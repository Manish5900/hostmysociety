import Link from "next/link"
import {
  ArrowRightIcon,
  BellRingIcon,
  CalendarCheckIcon,
  FileBarChartIcon,
  MessagesSquareIcon,
  ReceiptIndianRupeeIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"

const stats = [
  { value: "10x", label: "faster billing cycles" },
  { value: "98%", label: "on-time dues" },
  { value: "24/7", label: "resident access" },
  { value: "0", label: "spreadsheets needed" },
]

export function Stats() {
  return (
    <section className="bg-muted/30">
      <Separator />
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="text-center">
            <p className="text-3xl font-semibold tracking-tight sm:text-4xl">{s.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>
      <Separator />
    </section>
  )
}

const features = [
  { icon: ReceiptIndianRupeeIcon, title: "Maintenance & billing", desc: "Auto-generate invoices, collect online, send reminders and reconcile payments in a click." },
  { icon: WrenchIcon, title: "Complaint tracking", desc: "Residents raise issues, staff get assigned, everyone sees status until it's resolved." },
  { icon: BellRingIcon, title: "Notices & announcements", desc: "Broadcast to the whole society or a single wing instantly with read receipts." },
  { icon: UserCheckIcon, title: "Visitor management", desc: "Pre-approve guests, log entries at the gate and get notified when they arrive." },
  { icon: CalendarCheckIcon, title: "Amenity booking", desc: "Clubhouse, courts and halls — conflict-free scheduling with automatic fees." },
  { icon: FileBarChartIcon, title: "Reports & accounts", desc: "Transparent income, expenses and dues reports ready for every AGM." },
]

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Features" title="Everything your society needs" desc="Replace WhatsApp groups, paper registers and scattered spreadsheets with one source of truth." />
      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <Card key={f.title} className="group transition-all hover:-translate-y-1 hover:ring-primary/40 hover:shadow-xl hover:shadow-primary/5 [--card-spacing:--spacing(6)]">
            <CardHeader>
              <span className="mb-3 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <f.icon className="size-5" />
              </span>
              <CardTitle className="text-base">{f.title}</CardTitle>
              <CardDescription className="leading-relaxed">{f.desc}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </section>
  )
}

const steps = [
  { n: "01", title: "Set up your society", desc: "Add wings, flats and residents in minutes with bulk import." },
  { n: "02", title: "Invite your community", desc: "Residents and staff join with a link and get role-based access." },
  { n: "03", title: "Automate the rest", desc: "Billing, reminders and notices run on schedule while you relax." },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 bg-muted/30 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead eyebrow="How it works" title="Up and running in a day" desc="No training sessions. No complicated migration." />
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {steps.map((s) => (
            <Card key={s.n} className="[--card-spacing:--spacing(6)]">
              <CardHeader>
                <span className="bg-gradient-to-br from-primary to-fuchsia-500 bg-clip-text text-4xl font-semibold text-transparent">{s.n}</span>
                <CardTitle className="mt-2 text-base">{s.title}</CardTitle>
                <CardDescription>{s.desc}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}

const roles = [
  { icon: ShieldCheckIcon, title: "Committee & admins", points: ["Live dues and expense dashboards", "Approve bookings and expenses", "One-click reports for meetings"] },
  { icon: UsersIcon, title: "Residents", points: ["Pay maintenance from your phone", "Raise and track complaints", "Pre-approve visitors and book amenities"] },
  { icon: MessagesSquareIcon, title: "Staff & security", points: ["Gate entry log in seconds", "Assigned tasks and updates", "Direct line to residents"] },
]

export function Roles() {
  return (
    <section id="roles" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Who it's for" title="Built for everyone in the community" desc="Each role gets a focused experience with exactly the tools they need." />
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        {roles.map((r) => (
          <Card key={r.title} className="[--card-spacing:--spacing(6)]">
            <CardHeader>
              <r.icon className="size-6 text-primary" />
              <CardTitle className="mt-3 text-lg">{r.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5 text-muted-foreground">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                    {p}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}

const faqs = [
  { q: "How long does setup take?", a: "Most societies are live within a day. Bulk import brings in flats and residents from a spreadsheet." },
  { q: "Can residents pay online?", a: "Yes. Residents get invoices, payment links and receipts, and the committee sees dues update in real time." },
  { q: "Is our data secure?", a: "Access is role-based, so residents only see what concerns them, and all data is encrypted in transit." },
  { q: "Does it work on mobile?", a: "The whole platform is responsive and works great on any phone browser." },
]

export function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-24 sm:px-6">
      <SectionHead eyebrow="FAQ" title="Questions, answered" />
      <Accordion className="mt-10 rounded-2xl border bg-card px-5">
        {faqs.map((f, i) => (
          <AccordionItem key={f.q} value={f.q} className={i === faqs.length - 1 ? "border-b-0" : undefined}>
            <AccordionTrigger className="py-4 text-base">{f.q}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  )
}

export function Cta() {
  return (
    <section className="px-4 pb-24 sm:px-6">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-primary px-6 py-16 text-center text-primary-foreground">
        <div aria-hidden className="absolute -right-20 -top-20 size-72 rounded-full bg-fuchsia-500/40 blur-3xl" />
        <div aria-hidden className="absolute -bottom-24 -left-16 size-72 rounded-full bg-white/20 blur-3xl" />
        <h2 className="relative text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Ready to simplify society life?</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-primary-foreground/80">Join the communities that replaced chaos with clarity.</p>
        <Link href="/signup" className={buttonVariants({ variant: "secondary", size: "lg", className: "relative mt-8 h-11 px-6 text-base" })}>
          Get started free <ArrowRightIcon />
        </Link>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer>
      <Separator />
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
        <p>© SocietyHub. All rights reserved.</p>
        <div className="flex gap-5">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#faq" className="hover:text-foreground">FAQ</a>
          <Link href="/signin" className="hover:text-foreground">Log in</Link>
        </div>
      </div>
    </footer>
  )
}

function SectionHead({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-medium text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {desc && <p className="mt-3 text-muted-foreground">{desc}</p>}
    </div>
  )
}
