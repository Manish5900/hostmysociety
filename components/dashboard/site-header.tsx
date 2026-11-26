"use client"

import { usePathname } from "next/navigation"
import { ThemeToggle } from "@/components/landing/theme-toggle"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { getPageTitle } from "@/components/dashboard/nav"

export function SiteHeader({ userMenu }: { userMenu: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
      <SidebarTrigger className="-ml-1 cursor-pointer" />
      <Separator orientation="vertical" className="mr-1.5 data-vertical:h-4 data-vertical:self-center" />
      <h1 className="text-base font-medium">{getPageTitle(pathname)}</h1>
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        {userMenu}
      </div>
    </header>
  )
}
