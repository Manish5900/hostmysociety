"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Building2Icon } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { getNavForRole, isActivePath } from "@/components/dashboard/nav"
import type { UserRole } from "@/lib/constants/roles"

export function AppSidebar({ role }: { role: UserRole }) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  // The mobile sidebar is a sheet; close it after navigating.
  const closeOnMobile = () => isMobile && setOpenMobile(false)

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Brand only: a plain div, with the button's hover/press styles neutralised. */}
            {/* <SidebarMenuButton
              size="lg"
              render={<div />}
              className="cursor-default hover:bg-transparent hover:text-sidebar-foreground active:bg-transparent active:text-sidebar-foreground"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Building2Icon className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-lg leading-tight">
                <span className="truncate font-semibold">SocietyHub</span>
              </div>
            </SidebarMenuButton> */}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          {/* <SidebarGroupLabel>Platform</SidebarGroupLabel> */}
          <SidebarGroupContent>
            <SidebarMenu>
              {getNavForRole(role).map((item) => (
                <SidebarMenuItem className="font-medium" key={item.href}>
                  <SidebarMenuButton
                    isActive={isActivePath(pathname, item.href)}
                    tooltip={item.title}
                    className="data-active:bg-sidebar-foreground/10 data-active:hover:bg-sidebar-foreground/10 data-active:active:bg-sidebar-foreground/10"
                    render={<Link href={item.href} onClick={closeOnMobile} />}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {/* <SidebarRail /> */}
    </Sidebar>
  )
}
