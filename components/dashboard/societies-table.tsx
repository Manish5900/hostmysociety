"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Building2Icon, SearchIcon, XIcon } from "lucide-react"
import { SocietyRowActions } from "@/components/dashboard/societies/society-row-actions"
import { SocietyStatusBadge } from "@/components/dashboard/societies/society-status-badge"
import { DataTable, type DataTableColumn } from "@/components/shared/data-table"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { useSocieties } from "@/hooks/api/useSociety"
import { getStateLabel } from "@/lib/constants/app"
import type { SocietyListItem } from "@/lib/services/society.service"

const PAGE_SIZE = 10

type SocietyRow = SocietyListItem

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" })

const columns: DataTableColumn<SocietyRow>[] = [
  {
    id: "name",
    header: "Society",
    className: "font-medium",
    cell: (society) => (
      <Link href={`/societies/${society.id}`}>
        {society.name}
      </Link>
    ),
  },
  {
    id: "regNumber",
    header: "Reg. no.",
    className: "text-muted-foreground",
    cell: (society) => society.regNumber ?? "—",
  },
  {
    id: "location",
    header: "Location",
    cell: (society) => (
      <>
        <div>{society.address.city}</div>
        <div className="text-xs text-muted-foreground">
          {getStateLabel(society.address.state)} · {society.address.pincode}
        </div>
      </>
    ),
  },
  { id: "blocks", header: "Blocks", align: "right", className: "tabular-nums", cell: (society) => society.blocks.length },
  {
    id: "houses",
    header: "Houses",
    align: "right",
    className: "tabular-nums",
    cell: (society) => society.totalSocietyHouses,
  },
  {
    id: "status",
    header: "Status",
    cell: (society) => <SocietyStatusBadge status={society.status} />,
  },
  {
    id: "onboarded",
    header: "Onboarded",
    className: "text-muted-foreground",
    cell: (society) => dateFormat.format(new Date(society.createdAt)),
  },
  { id: "actions", header: "Actions", align: "center", cell: (society) => <SocietyRowActions society={society} /> },
]

export function SocietiesTable() {
  const router = useRouter()
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)

  // Debounce typing so we don't hit the API on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const { societies, totalPages, isLoading, isValidating, error, mutate } = useSocieties({
    q: query,
    page,
    limit: PAGE_SIZE,
  })

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 pt-0 p-4 sm:flex-row sm:items-center sm:justify-between">
          <InputGroup className="sm:max-w-sm">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Search by name, reg. no., city, state or pincode"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search societies"
            />
            {search && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setSearch("")}>
                  <XIcon />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>

        <DataTable
          columns={columns}
          data={societies}
          getRowId={(society) => society.id}
          onRowClick={(society) => router.push(`/societies/${society.id}`)}
          className={isValidating && !isLoading ? "opacity-60 transition-opacity" : undefined}
          isLoading={isLoading}
          error={
            error && (
              <>
                Couldn&apos;t load societies.{" "}
                <Button variant="link" className="h-auto p-0" onClick={() => mutate()}>
                  Try again
                </Button>
              </>
            )
          }
          empty={{
            icon: <Building2Icon />,
            title: "No societies found",
            description: query ? `Nothing matches “${query}”. Try a different search.` : "Onboarded societies will appear here.",
          }}
          pagination={
            societies && { page, totalPages, onPageChange: setPage, className: "px-5 pb-5" }
          }
        />
      </CardContent>
    </Card>
  )
}
