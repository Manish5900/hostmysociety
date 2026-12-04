import { apiGet, apiPatch, apiPost, type Paginated } from "@/lib/api-client"
import type {
  ComplaintCategory,
  ComplaintLogAction,
  ComplaintPriority,
  ComplaintStatus,
} from "@/lib/constants/complaints"
import type { UserRole } from "@/lib/constants/roles"
import type { RaiseComplaintInput, UpdateComplaintValues } from "@/lib/validations/complaint"

export type ComplaintLogEntry = {
  action: ComplaintLogAction
  status: ComplaintStatus | null
  name: string
  role: UserRole
  at: string
  note: string | null
}

/** A complaint as returned by the list endpoint. */
export type ComplaintRow = {
  id: string
  category: ComplaintCategory
  title: string
  description: string | null
  priority: ComplaintPriority
  status: ComplaintStatus
  block: string | null
  houseNumber: string | null
  raisedBy: { id: string; fullName: string; email: string; role: UserRole } | null
  society: { id: string; name: string } | null
  createdAt: string
  resolvedAt: string | null
  /** Oldest first. */
  history: ComplaintLogEntry[]
  canUpdate: boolean
  canWithdraw: boolean
  canReopen: boolean
}

export type ComplaintListParams = { status?: string; category?: string; societyId?: string; page?: number; limit?: number }

export const getComplaints = ({ status = "", category = "", societyId = "", page = 1, limit = 10 }: ComplaintListParams) =>
  apiGet<Paginated<ComplaintRow>>(
    `/api/complaints?${new URLSearchParams({ status, category, societyId, page: String(page), limit: String(limit) })}`
  )

export const raiseComplaint = (values: RaiseComplaintInput) => apiPost<{ message: string }>("/api/complaints", values)

export const updateComplaint = (complaintId: string, values: Partial<UpdateComplaintValues> & Pick<UpdateComplaintValues, "action">) =>
  apiPatch<{ message: string }>(`/api/complaints/${complaintId}`, values)
