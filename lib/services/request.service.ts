import { apiGet, apiPatch, apiPost, type Paginated } from "@/lib/api-client"
import type { Occupancy, RequestLogAction, RequestStatus, RequestType } from "@/lib/constants/requests"
import type { UserRole } from "@/lib/constants/roles"
import type { HouseDetailsValues, RaiseRequestValues, ReviewRequestValues } from "@/lib/validations/request"

export type RequestItem = {
  id: string
  type: RequestType
  status: RequestStatus
  block: string | null
  houseNumber: string | null
  role: UserRole | null
  person: { firstName: string; lastName: string; email: string } | null
  occupancy: Occupancy | null
  previousOccupancy: Occupancy | null
  note: string | null
  rejectionReason: string | null
  createdAt: string
  reviewedAt: string | null
  /** Who approved or rejected it, and when. */
  reviewedBy: { name: string; role: UserRole; at: string } | null
  /** Full log, oldest first. */
  history: RequestLogEntry[]
}

export type RequestLogEntry = {
  action: RequestLogAction
  by: string | null
  name: string
  role: UserRole
  at: string
  reason: string | null
}

export type RequestRow = RequestItem & {
  /** Whom it is about (for adds: the account created on approval). */
  user: {
    id: string
    fullName: string
    email: string
    role: UserRole
    block: string | null
    houseNumber: string | null
  } | null
  requestedBy: { id: string; fullName: string; role: UserRole } | null
  society: { id: string; name: string } | null
  /** The signed-in user may approve or reject it. */
  canReview: boolean
}

export type MyHouse = {
  verified: { block: string | null; houseNumber: string } | null
  request: RequestItem | null
  occupancy: Occupancy | null
  occupancyRequest: RequestItem | null
  /** The society's named blocks; empty when it has none. */
  blocks: string[]
}

export type RequestListParams = {
  status?: string
  type?: string
  societyId?: string
  sortBy?: "createdAt" | "requestedBy"
  sortDir?: "asc" | "desc"
  page?: number
  limit?: number
}

export const getMyHouse = () => apiGet<{ data: MyHouse }>("/api/me/house")

export const requestHouse = (values: HouseDetailsValues) =>
  apiPost<{ message: string; data: RequestItem }>("/api/me/house", values)

export const getRequests = ({
  status = "",
  type = "",
  societyId = "",
  sortBy,
  sortDir,
  page = 1,
  limit = 10,
}: RequestListParams) =>
  apiGet<Paginated<RequestRow>>(
    `/api/requests?${new URLSearchParams({
      status,
      type,
      societyId,
      sortBy: sortBy ?? "",
      sortDir: sortDir ?? "",
      page: String(page),
      limit: String(limit),
    })}`
  )

export const raiseRequest = (values: RaiseRequestValues) =>
  apiPost<{ message: string; applied: boolean }>("/api/requests", values)

export const reviewRequest = (requestId: string, values: ReviewRequestValues) =>
  apiPatch<{ message: string }>(`/api/requests/${requestId}`, values)
