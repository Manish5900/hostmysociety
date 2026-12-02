import { apiGet, apiPost, type Paginated } from "@/lib/api-client"
import type { AdminStatus } from "@/lib/constants/config"
import type { Occupancy } from "@/lib/constants/requests"
import type { UserRole } from "@/lib/constants/roles"
import type { InviteMemberValues } from "@/lib/validations/member"

/** A member as returned by the members list endpoint. */
export type MemberListItem = {
  id: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  role: UserRole
  block: string | null
  houseNumber: string | null
  /** Owners: who lives in the house. */
  occupancy: Occupancy | null
  status: AdminStatus
  createdAt: string
}

export type MemberListParams = { q?: string; role?: string; page?: number; limit?: number }

/** `emailSent` is false when the invitation email failed. */
export type MemberMutationResponse = { message: string; emailSent?: boolean }

export const getMembers = (societyId: string, { q = "", role = "", page = 1, limit = 10 }: MemberListParams) =>
  apiGet<Paginated<MemberListItem>>(
    `/api/societies/${societyId}/members?${new URLSearchParams({ q, role, page: String(page), limit: String(limit) })}`
  )

export const inviteMember = (societyId: string, values: InviteMemberValues) =>
  apiPost<MemberMutationResponse>(`/api/societies/${societyId}/members`, values)

export const resendMemberInvitation = (societyId: string, memberId: string) =>
  apiPost<MemberMutationResponse>(`/api/societies/${societyId}/members/${memberId}/resend-invitation`)
