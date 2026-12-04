"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangleIcon, HomeIcon, SearchIcon, UserRoundIcon, XIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { OCCUPANCY, OCCUPANCY_LABELS } from "@/lib/constants/requests"
import type { RegistryHouse, SocietyHouses } from "@/lib/house-registry"
import { floorLabel } from "@/lib/society-structure"
import { cn } from "@/lib/utils"

const STATUS_FILTERS = {
  all: "All houses",
  owned: "With owner",
  rented: "Rented",
  vacant: "Vacant",
  unassigned: "No one linked",
} as const
type StatusFilter = keyof typeof STATUS_FILTERS

const matchesStatus = (house: RegistryHouse, status: StatusFilter) =>
  status === "all" ||
  (status === "owned" && !!house.owner) ||
  (status === "rented" && house.tenants.length > 0) ||
  (status === "vacant" && house.owner?.occupancy === OCCUPANCY.VACANT) ||
  (status === "unassigned" && !house.owner && !house.tenants.length)

const matchesSearch = (house: RegistryHouse, q: string) =>
  !q ||
  [house.label, house.owner?.fullName, house.owner?.email, ...house.tenants.flatMap((t) => [t.fullName, t.email])]
    .filter(Boolean)
    .some((value) => value!.toLowerCase().includes(q))

type HousesBoardProps = {
  data: SocietyHouses
  /** Super admin: all societies (shows a picker) and the selected one, kept in links. */
  societies?: { id: string; name: string }[]
  societyId: string
  /** Residents: house numbers only (no owners / tenants, no detail page), own houses marked. */
  restricted?: boolean
}

/** Every house of the society by block and floor, with owner and tenants; filter, search, open a house. */
export function HousesBoard({ data, societies, societyId, restricted = false }: HousesBoardProps) {
  const router = useRouter()
  const [search, setSearch] = useState("")
  const [block, setBlock] = useState("")
  const [status, setStatus] = useState<StatusFilter>("all")
  const q = search.trim().toLowerCase()
  const query = societies ? `?society=${societyId}` : ""

  const blocks = useMemo(
    () =>
      data.blocks
        .filter((item) => !block || item.block === block)
        .map((item) => ({
          ...item,
          floors: item.floors
            .map((floor) => ({ ...floor, houses: floor.houses.filter((h) => matchesStatus(h, status) && matchesSearch(h, q)) }))
            .filter((floor) => floor.houses.length > 0),
        }))
        .filter((item) => item.floors.length > 0),
    [data.blocks, block, status, q]
  )
  const others = data.others.filter((h) => !block && matchesStatus(h, status) && matchesSearch(h, q))
  const { summary } = data

  return (
    <div className="grid gap-4 md:gap-5">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {(restricted
          ? [["Houses", summary.total]]
          : [
              ["Houses", summary.total],
              ["With owner", summary.withOwner],
              ["Rented", summary.rented],
              ["Vacant", summary.vacant],
              ["No one linked", summary.unassigned],
            ]
        ).map(([label, value]) => (
          <Card key={label} size="sm">
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {societies && (
          <NativeSelect
            className="sm:w-56"
            aria-label="Society"
            value={societyId}
            onChange={(event) => router.push(event.target.value ? `/houses?society=${event.target.value}` : "/houses")}
          >
            <NativeSelectOption value="">All societies</NativeSelectOption>
            {societies.map((item) => (
              <NativeSelectOption key={item.id} value={item.id}>
                {item.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <InputGroup className="sm:max-w-xs">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            placeholder={restricted ? "Search house number" : "Search house, owner or tenant"}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search houses"
          />
          {search && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setSearch("")}>
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        {data.blocks.length > 1 && (
          <NativeSelect className="sm:w-40" aria-label="Block" value={block} onChange={(event) => setBlock(event.target.value)}>
            <NativeSelectOption value="">All blocks</NativeSelectOption>
            {data.blocks.map((item) => (
              <NativeSelectOption key={item.block} value={item.block}>
                {item.block ? `Block ${item.block}` : "Unnamed block"}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        {!restricted && (
          <NativeSelect
            className="sm:w-44"
            aria-label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
          >
            {Object.entries(STATUS_FILTERS).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>

      {blocks.length === 0 && others.length === 0 && (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HomeIcon />
                </EmptyMedia>
                <EmptyTitle>No houses found</EmptyTitle>
                <EmptyDescription>
                  {data.summary.total ? "Nothing matches these filters." : "Add blocks and floors to the society structure first."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      )}

      {blocks.map((item) => (
        <Card key={item.block || "unnamed"}>
          <CardHeader>
            <CardTitle>{item.block ? `Block ${item.block}` : "Houses"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5">
            {item.floors.map((floor) => (
              <div key={String(floor.floor)} className="grid gap-2">
                {floorLabel(floor.floor) && <p className="text-xs font-medium text-muted-foreground">{floorLabel(floor.floor)}</p>}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
                  {floor.houses.map((house) => (
                    <HouseTile key={house.slug} house={house} href={restricted ? undefined : `/houses/${house.slug}${query}`} />
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      {others.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="size-4 text-amber-600 dark:text-amber-400" />
              Not in the society structure
            </CardTitle>
            <CardDescription>
              Houses linked to members that the blocks and floors don&apos;t define. Fix the member&apos;s house or the structure.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
              {others.map((house) => (
                <HouseTile key={house.slug} house={house} href={restricted ? undefined : `/houses/${house.slug}${query}`} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

/** A house; without `href` (residents) it's a plain number tile, with the viewer's own houses marked. */
function HouseTile({ house, href }: { house: RegistryHouse; href?: string }) {
  if (!href) {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-2 rounded-lg border p-3 text-sm",
          house.mine && "border-primary/60 bg-primary/5"
        )}
      >
        <span className="font-semibold tabular-nums">{house.label}</span>
        {house.mine && (
          <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
            Your house
          </Badge>
        )}
      </div>
    )
  }
  const empty = !house.owner && !house.tenants.length
  return (
    <Link
      href={href}
      className={cn(
        "group grid gap-1.5 rounded-lg border p-3 text-sm transition-colors hover:border-primary/50 hover:bg-accent/40",
        empty && "border-dashed bg-muted/20"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold tabular-nums group-hover:text-primary">{house.label}</span>
        {house.conflict ? (
          <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
            2 owners
          </Badge>
        ) : (
          house.owner?.occupancy && (
            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
              {OCCUPANCY_LABELS[house.owner.occupancy]}
            </Badge>
          )
        )}
      </div>
      <div className="flex min-w-0 items-center gap-1.5 text-xs">
        <HomeIcon className="size-3 shrink-0 text-muted-foreground" />
        <span className={cn("truncate", !house.owner && "text-muted-foreground")}>{house.owner?.fullName ?? "No owner"}</span>
      </div>
      {house.tenants.length > 0 && (
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <UserRoundIcon className="size-3 shrink-0" />
          <span className="truncate">
            {house.tenants[0].fullName}
            {house.tenants.length > 1 && ` +${house.tenants.length - 1}`}
          </span>
        </div>
      )}
    </Link>
  )
}
