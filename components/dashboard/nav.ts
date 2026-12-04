import { Building2Icon, HouseIcon, InboxIcon, LayoutDashboardIcon, LayoutGridIcon, MessageSquareWarningIcon, LifeBuoyIcon, SettingsIcon, UsersIcon, type LucideIcon } from "lucide-react"
import { DASHBOARD_ROLES, RESIDENT_ROLES, STAFF_ROLES, UserRole } from "@/lib/constants/roles"

export type NavItem = { title: string; href: string; icon: LucideIcon; roles: readonly UserRole[] }

/** Sidebar items; each is shown only to the listed roles. Pages enforce the same roles server side. */
export const DASHBOARD_NAV: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboardIcon, roles: STAFF_ROLES },
  { title: "Home", href: "/home", icon: HouseIcon, roles: RESIDENT_ROLES },
  { title: "Societies", href: "/societies", icon: Building2Icon, roles: [UserRole.SuperAdmin] },
  { title: "Members", href: "/members", icon: UsersIcon, roles: STAFF_ROLES },
  // Every house from the society structure, with owners, tenants and history.
  // Staff see owners, tenants and history; everyone else only the house numbers.
  { title: "Houses", href: "/houses", icon: LayoutGridIcon, roles: DASHBOARD_ROLES },
  { title: "Requests", href: "/requests", icon: InboxIcon, roles: DASHBOARD_ROLES },
  // Anyone raises complaints; staff see and work on all of them.
  { title: "Complaints", href: "/complaints", icon: MessageSquareWarningIcon, roles: DASHBOARD_ROLES },
  { title: "Settings", href: "/settings", icon: SettingsIcon, roles: DASHBOARD_ROLES },
]

/** Pages reachable outside the sidebar (e.g. from the user menu) that still need a header title. */
const EXTRA_PAGES: NavItem[] = [
  { title: "Help", href: "/help", icon: LifeBuoyIcon, roles: DASHBOARD_ROLES },
  { title: "Onboard society", href: "/societies/add", icon: Building2Icon, roles: [UserRole.SuperAdmin] },
  // Admins open these from the Dashboard ("Society details"), not the sidebar.
  { title: "Society details", href: "/society", icon: Building2Icon, roles: [UserRole.Admin] },
  { title: "Edit society", href: "/society/edit", icon: Building2Icon, roles: [UserRole.Admin] },
]

export const getNavForRole = (role: UserRole) => DASHBOARD_NAV.filter((item) => item.roles.includes(role))

export const isActivePath = (pathname: string, href: string) =>
  href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)

/** Title of the most specific page matching the path (e.g. /societies/new beats /societies). */
export const getPageTitle = (pathname: string) =>
  [...DASHBOARD_NAV, ...EXTRA_PAGES]
    .filter((item) => isActivePath(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.title ?? "Dashboard"
