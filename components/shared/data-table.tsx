"use client"

import type { MouseEvent, ReactNode } from "react"
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, InboxIcon } from "lucide-react"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

const INTERACTIVE = "a, button, input, select, textarea, label, [role='menuitem'], [role='dialog'], [data-no-row-click]"

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const

export type DataTableColumn<T> = {
  /** Unique key for the column. */
  id: string
  header: ReactNode
  /** Renders the cell for one row. */
  cell: (row: T, index: number) => ReactNode
  align?: keyof typeof ALIGN
  /** Extra classes for the body cells. */
  className?: string
  /** Extra classes for the header cell. */
  headerClassName?: string
  /** Makes the header a sort button (needs `sort` and `onSortChange` on the table). */
  sortable?: boolean
}

export type SortDirection = "asc" | "desc"

/** Current sort: the column id and direction. */
export type DataTableSort = { id: string; direction: SortDirection }

export type DataTablePaginationProps = {
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  className?: string
}

type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  /** Rows to show. `undefined` while the first load is pending. */
  data: T[] | undefined
  getRowId: (row: T) => string
  /** Shows skeleton rows. */
  isLoading?: boolean
  loadingRows?: number
  /** When set, shown instead of the rows (e.g. a message with a retry button built by the caller). */
  error?: ReactNode
  /** Shown when there are no rows. */
  empty?: { icon?: ReactNode; title?: ReactNode; description?: ReactNode }
  /** Makes the whole row clickable. Clicks on links, buttons, inputs and menus inside the row are ignored. */
  onRowClick?: (row: T) => void
  /** Omit to hide pagination. Hidden automatically when there is only one page. */
  pagination?: DataTablePaginationProps
  /** Sorted column; sorting itself is up to the caller (e.g. the API). */
  sort?: DataTableSort
  /** Called when a sortable header is clicked: first click sorts ascending, then toggles. */
  onSortChange?: (sort: DataTableSort) => void
  className?: string
}

/**
 * Generic table: pass columns, rows and (optionally) pagination.
 * Handles loading skeletons, empty and error states; anything else (refetch, retry) is up to the caller.
 */
export function DataTable<T>({
  columns,
  data,
  getRowId,
  isLoading = false,
  loadingRows = 5,
  error,
  empty,
  onRowClick,
  pagination,
  sort,
  onSortChange,
  className,
}: DataTableProps<T>) {
  function handleRowClick(row: T, event: MouseEvent<HTMLTableRowElement>) {
    const target = event.target as HTMLElement
    // React bubbles events from portals (dialogs, menus) through the row; only react to clicks inside it.
    if (!event.currentTarget.contains(target)) return
    if (target.closest(INTERACTIVE)) return
    // Don't navigate when the user is selecting text.
    if (window.getSelection()?.toString()) return
    onRowClick?.(row)
  }

  const rows = data ?? []
  const hasError = !!error
  const showEmpty = !isLoading && (hasError || rows.length === 0)

  return (
    <div className={className}>
      <div>
        <Table>
          <TableHeader className="border-t bg-muted/60">
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => (
                <TableHead
                  key={column.id}
                  className={cn("font-semibold text-muted-foreground", ALIGN[column.align ?? "left"], column.headerClassName)}
                >
                  {column.sortable && onSortChange ? (
                    <SortButton
                      label={column.header}
                      direction={sort?.id === column.id ? sort.direction : undefined}
                      align={column.align}
                      onClick={() =>
                        onSortChange({
                          id: column.id,
                          direction: sort?.id === column.id && sort.direction === "asc" ? "desc" : "asc",
                        })
                      }
                    />
                  ) : (
                    column.header
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: loadingRows }, (_, i) => (
                <TableRow key={`loading-${i}`}>
                  {columns.map((column) => (
                    <TableCell key={column.id}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!isLoading &&
              !hasError &&
              rows.map((row, index) => (
                <TableRow
                  key={getRowId(row)}
                  className={cn(onRowClick && "cursor-pointer")}
                  onClick={onRowClick && ((event) => handleRowClick(row, event))}
                >
                  {columns.map((column) => (
                    <TableCell key={column.id} className={cn(ALIGN[column.align ?? "left"], column.className)}>
                      {column.cell(row, index)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
          </TableBody>
        </Table>

        {showEmpty && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">{empty?.icon ?? <InboxIcon />}</EmptyMedia>
              {hasError ? (
                <EmptyDescription>{error}</EmptyDescription>
              ) : (
                <>
                  <EmptyTitle>{empty?.title ?? "No results"}</EmptyTitle>
                  {empty?.description && <EmptyDescription>{empty.description}</EmptyDescription>}
                </>
              )}
            </EmptyHeader>
          </Empty>
        )}
      </div>

      {pagination && <DataTablePagination {...pagination} />}
    </div>
  )
}

/** Page numbers to show, with `null` marking a gap: 1 … 4 5 6 … 10 */
function pageList(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total))
  const sorted = [...pages].sort((a, b) => a - b)
  return sorted.flatMap((page, i) => (i > 0 && page - sorted[i - 1] > 1 ? [null, page] : [page]))
}

/** Numbered pagination. Renders nothing when there is only one page. */
export function DataTablePagination({ page, totalPages, onPageChange, className }: DataTablePaginationProps) {
  if (totalPages <= 1) return null

  const goTo = (target: number) => (event: MouseEvent) => {
    event.preventDefault()
    if (target >= 1 && target <= totalPages && target !== page) onPageChange(target)
  }
  const edge = (disabled: boolean) => ({
    "aria-disabled": disabled,
    className: disabled ? "pointer-events-none opacity-50" : undefined,
  })

  return (
    <Pagination className={cn("justify-end", className)}>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="#" onClick={goTo(page - 1)} {...edge(page <= 1)} />
        </PaginationItem>
        {pageList(page, totalPages).map((p, i) =>
          p === null ? (
            <PaginationItem key={`gap-${i}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={p}>
              <PaginationLink href="#" isActive={p === page} onClick={goTo(p)}>
                {p}
              </PaginationLink>
            </PaginationItem>
          )
        )}
        <PaginationItem>
          <PaginationNext href="#" onClick={goTo(page + 1)} {...edge(page >= totalPages)} />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}

/** Header button with the sort direction; the arrow is faint until the column is sorted. */
function SortButton({
  label,
  direction,
  align,
  onClick,
}: {
  label: ReactNode
  direction?: SortDirection
  align?: keyof typeof ALIGN
  onClick: () => void
}) {
  const Icon = direction === "asc" ? ArrowUpIcon : direction === "desc" ? ArrowDownIcon : ArrowUpDownIcon
  return (
    <button
      type="button"
      onClick={onClick}
      aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}
      className={cn(
        "-mx-1.5 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 font-semibold hover:bg-muted hover:text-foreground",
        direction && "text-foreground",
        align === "right" && "flex-row-reverse"
      )}
    >
      {label}
      <Icon className={cn("size-3.5", !direction && "opacity-50")} aria-hidden />
      <span className="sr-only">
        {direction ? `, sorted ${direction === "asc" ? "ascending" : "descending"}` : ", sortable"}
      </span>
    </button>
  )
}
