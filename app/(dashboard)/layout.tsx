import type { Metadata } from "next"
import { Suspense } from "react"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { SiteHeader } from "@/components/dashboard/site-header"
import { UserMenu } from "@/components/dashboard/user-menu"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { TooltipProvider } from "@/components/ui/tooltip"
import { requireUser } from "@/lib/auth/guards"
import { USER_ROLE_LABELS } from "@/lib/constants/roles"

export const metadata: Metadata = { title: "Dashboard — SocietyHub" }

/** One shell for every dashboard role; the sidebar items depend on the signed-in user's role. */
async function DashboardShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser()

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar role={user.role} />
      <SidebarInset className="min-h-0 overflow-hidden">
        <SiteHeader
          userMenu={
            <UserMenu
              user={{
                firstName: user.firstName,
                lastName: user.lastName,
                fullName: user.fullName,
                email: user.email,
                roleLabel: USER_ROLE_LABELS[user.role],
              }}
            />
          }
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex flex-col gap-4 p-4 md:gap-5 md:p-5">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

function ShellSkeleton() {
  return (
    <div className="flex h-svh">
      <div className="hidden w-56 flex-col gap-3 border-r bg-sidebar p-3 md:flex">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center justify-between border-b px-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="space-y-4 p-4 md:p-5">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </div>
  )
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      {/* The session is read at request time, so the whole shell streams in behind this boundary. */}
      <Suspense fallback={<ShellSkeleton />}>
        <DashboardShell>{children}</DashboardShell>
      </Suspense>
    </TooltipProvider>
  )
}
