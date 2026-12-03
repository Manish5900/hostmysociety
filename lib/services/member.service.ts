import { apiGet, apiPatch, apiPost, type Paginated } from "@/lib/api-client"
import type { AdminStatus } from "@/lib/constants/config"
import type { UserRole } from "@/lib/constants/roles"
import type { MemberHouse } from "@/lib/houses"
import type { JoinSocietyValues } from "@/lib/validations/join"
import type { InviteMemberValues } from "@/lib/validations/member"

/** A member as returned by the members list endpoint. */
export type MemberListItem = {
  id: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  role: UserRole
  /** Verified houses (owners may own several, tenants rent several); owners: with occupancy. */
  houses: MemberHouse[]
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

/** A society's self-registration link (`/join/<code>`); `code` is null until it's first turned on. */
export type JoinLink = { code: string | null; enabled: boolean }

export const getJoinLink = (societyId: string) => apiGet<{ data: JoinLink }>(`/api/societies/${societyId}/join-link`)

export const setJoinLinkEnabled = (societyId: string, enabled: boolean) =>
  apiPatch<{ message: string; data: JoinLink }>(`/api/societies/${societyId}/join-link`, { enabled })

export const regenerateJoinLink = (societyId: string) =>
  apiPost<{ message: string; data: JoinLink }>(`/api/societies/${societyId}/join-link`)

/** Public self-registration through a join link. */
export const joinSociety = (code: string, values: JoinSocietyValues) =>
  apiPost<{ message: string }>(`/api/join/${encodeURIComponent(code)}`, values)
