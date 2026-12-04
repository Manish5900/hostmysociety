import { apiGet, apiPatch, apiPost, apiPut, type Paginated } from "@/lib/api-client"
import type { Occupancy, RequestLogAction, RequestStatus, RequestType } from "@/lib/constants/requests"
import type { UserRole } from "@/lib/constants/roles"
import type { MemberHouse } from "@/lib/houses"
import type { EditRequestInput, HouseDetailsInput, RaiseRequestValues, ReviewRequestValues } from "@/lib/validations/request"

export type RequestItem = {
  id: string
  type: RequestType
  status: RequestStatus
  block: string | null
  houseNumber: string | null
  /** Every house in the request (the first is `block`/`houseNumber`); one entry for single-house requests. */
  houses: { block: string | null; houseNumber: string }[]
  /** House change: the member's house being replaced (null on older requests). */
  fromBlock: string | null
  fromHouseNumber: string | null
  role: UserRole | null
  person: { firstName: string; lastName: string; email: string } | null
  occupancy: Occupancy | null
  previousOccupancy: Occupancy | null
  note: string | null
  /** Change owner: the day ownership was legally transferred (ISO), null otherwise. */
  transferDate: string | null
  /** Occupancy change to Rented: the day the house is rented from (ISO). */
  rentedFrom: string | null
  /** Raised by the new resident through the society's join link / QR code. */
  selfRegistered: boolean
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
    houses: MemberHouse[]
  } | null
  requestedBy: { id: string; fullName: string; role: UserRole } | null
  society: { id: string; name: string; blocks: string[] } | null
  /** The signed-in user may approve or reject it. */
  canReview: boolean
  /** The signed-in user may edit it (requester or reviewer, while pending). */
  canEdit: boolean
}

/** One of the signed-in user's verified houses; owners: with occupancy and its latest open/rejected request. */
/** A tenant living in one of the user's houses. */
export type HouseTenant = { id: string; fullName: string; email: string; rentedFrom: string | null; invited: boolean }

export type MyHouseItem = MemberHouse & {
  tenants: HouseTenant[]
  occupancyRequest: RequestItem | null
  /** Latest open or rejected Change owner request for this house; while pending the house can't be changed. */
  changeOwnerRequest: RequestItem | null
}

export type SoldHouse = {
  block: string | null
  houseNumber: string
  soldAt: string
  soldTo: string | null
  /** The day ownership was legally transferred. */
  transferredOn: string | null
}

export type MyHouses = {
  houses: MyHouseItem[]
  /** Open house add/change requests, and rejected ones until a newer request is sent for the same house. */
  requests: RequestItem[]
  /** Owners: houses handed to a new owner (read-only, shown as "Sold out"), newest first. */
  soldHouses: SoldHouse[]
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

export const getMyHouses = () => apiGet<{ data: MyHouses }>("/api/me/house")

export const requestHouse = (values: HouseDetailsInput) =>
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

export const editRequest = (requestId: string, values: EditRequestInput) =>
  apiPut<{ message: string }>(`/api/requests/${requestId}`, values)

export const reviewRequest = (requestId: string, values: ReviewRequestValues) =>
  apiPatch<{ message: string }>(`/api/requests/${requestId}`, values)
