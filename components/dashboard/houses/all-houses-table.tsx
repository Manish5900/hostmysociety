"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { HomeIcon, SearchIcon, XIcon } from "lucide-react"
import { DataTable, type DataTableColumn } from "@/components/shared/data-table"
import { RequestStatusBadge } from "@/components/shared/request-status-badge"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { OCCUPANCY_LABELS } from "@/lib/constants/requests"
import { formatDate } from "@/lib/format"
import type { AllHousesPage, AllHousesRow, AllHousesStatus } from "@/lib/house-registry"

const STATUS_OPTIONS: Record<AllHousesStatus, string> = {
  all: "All houses",
  owned: "With owner",
  rented: "Rented",
  vacant: "Vacant",
  unassigned: "No one linked",
}

type AllHousesTableProps = {
  result: AllHousesPage
  societies: { id: string; name: string }[]
  q: string
  status: AllHousesStatus
}

/** Super admin: houses of every society, paginated, with search, status and a society filter. */
export function AllHousesTable({ result, societies, q, status }: AllHousesTableProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [search, setSearch] = useState(q)

  const go = (next: { society?: string; q?: string; status?: string; page?: number }) => {
    const params = new URLSearchParams()
    const value = { q, status, page: 1, ...next }
    if (next.society) params.set("society", next.society)
    if (value.q) params.set("q", value.q)
    if (value.status && value.status !== "all") params.set("status", value.status)
    if (value.page > 1) params.set("page", String(value.page))
    startTransition(() => router.push(`/houses${params.size ? `?${params}` : ""}`))
  }

  // Debounce typing so we don't reload on every keystroke.
  useEffect(() => {
    if (search.trim() === q) return
    const timer = setTimeout(() => go({ q: search.trim() }), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const columns: DataTableColumn<AllHousesRow>[] = [
    {
      id: "house",
      header: "House",
      cell: (house) => <span className="font-semibold tabular-nums">{house.label}</span>,
    },
    { id: "society", header: "Society", cell: (house) => house.society.name },
    {
      id: "owner",
      header: "Owner",
      cell: (house) =>
        house.owner ? (
          <>
            <div className="font-medium">
              {house.owner.fullName}
              {house.conflict && (
                <Badge variant="destructive" className="ml-2 h-5 px-1.5 text-[10px]">
                  2 owners
                </Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground">{house.owner.email}</div>
          </>
        ) : (
          <span className="text-muted-foreground">No owner</span>
        ),
    },
    {
      id: "occupancy",
      header: "Occupancy",
      cell: (house) => (house.owner?.occupancy ? OCCUPANCY_LABELS[house.owner.occupancy] : "—"),
    },
    {
      id: "tenants",
      header: "Tenants",
      cell: (house) =>
        house.tenants.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <div className="grid gap-1">
            {house.tenants.map((tenant) => (
              <div key={tenant.id} className="flex flex-wrap items-center gap-x-1.5 text-sm">
                <span>{tenant.fullName}</span>
                {tenant.rentedFrom && <span className="text-xs text-muted-foreground">since {formatDate(tenant.rentedFrom)}</span>}
                {tenant.invited && <RequestStatusBadge status="pending" label="Invited" />}
              </div>
            ))}
          </div>
        ),
    },
  ]

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 p-4 pt-0 sm:flex-row sm:flex-wrap sm:items-center">
          <NativeSelect
            className="sm:w-56"
            aria-label="Society"
            value=""
            onChange={(event) => event.target.value && go({ society: event.target.value })}
          >
            <NativeSelectOption value="">All societies</NativeSelectOption>
            {societies.map((society) => (
              <NativeSelectOption key={society.id} value={society.id}>
                {society.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <InputGroup className="sm:max-w-xs">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Search house, society, owner or tenant"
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
          <NativeSelect
            className="sm:w-44"
            aria-label="Status"
            value={status}
            onChange={(event) => go({ status: event.target.value })}
          >
            {Object.entries(STATUS_OPTIONS).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <span className="text-sm text-muted-foreground sm:ml-auto">{result.total.toLocaleString("en-IN")} houses</span>
        </div>
        <DataTable
          columns={columns}
          data={result.data}
          getRowId={(house) => `${house.society.id}-${house.slug}`}
          className={pending ? "opacity-60 transition-opacity" : undefined}
          onRowClick={(house) => router.push(`/houses/${house.slug}?society=${house.society.id}`)}
          empty={{
            icon: <HomeIcon />,
            title: "No houses found",
            description: q || status !== "all" ? "Nothing matches these filters." : "No society has blocks and floors set up yet.",
          }}
          pagination={{
            page: result.page,
            totalPages: result.totalPages,
            onPageChange: (page) => go({ page }),
            className: "px-5 pb-5",
          }}
        />
      </CardContent>
    </Card>
  )
}
