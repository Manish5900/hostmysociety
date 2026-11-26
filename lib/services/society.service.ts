import { apiGet, apiPatch, apiPost, type Paginated } from "@/lib/api-client"
import type { ManualSocietyStatus, SocietyStatus } from "@/lib/constants/config"
import type { OnboardSocietyValues, SocietyAdminValues } from "@/lib/validations/admin"
import type { UpdateSocietyValues } from "@/lib/validations/society"

/** A society as returned by the list endpoint. */
export type SocietyListItem = {
  id: string
  name: string
  regNumber?: string
  address: { city: string; state: string; pincode: string }
  totalSocietyHouses: number
  blocks: unknown[]
  status: SocietyStatus
  createdAt: string
}

export type SocietyListParams = { q?: string; page?: number; limit?: number }

export type CreateSocietyResponse = { message: string; emailSent: boolean; data: { id: string; status: SocietyStatus } }


export const getSocieties = ({ q = "", page = 1, limit = 10 }: SocietyListParams) =>
  apiGet<Paginated<SocietyListItem>>(`/api/societies?${new URLSearchParams({ q, page: String(page), limit: String(limit) })}`)

export const createSociety = (values: OnboardSocietyValues) => apiPost<CreateSocietyResponse>("/api/societies", values)

export const updateSociety = (societyId: string, values: UpdateSocietyValues) =>
  apiPatch(`/api/societies/${societyId}`, values)

export const updateSocietyStatus = (societyId: string, status: ManualSocietyStatus) =>
  apiPatch(`/api/societies/${societyId}/status`, { status })


/** `emailSent` is false when the invitation email failed, null when none was needed. */
export type AdminMutationResponse = { message: string; emailSent?: boolean | null }

export const addSocietyAdmin = (societyId: string, values: SocietyAdminValues) =>
  apiPost<AdminMutationResponse>(`/api/societies/${societyId}/admins`, values)

export const updateSocietyAdmin = (societyId: string, adminId: string, values: SocietyAdminValues) =>
  apiPatch<AdminMutationResponse>(`/api/societies/${societyId}/admins/${adminId}`, values)

export const resendAdminInvitation = (societyId: string, adminId: string) =>
  apiPost<AdminMutationResponse>(`/api/societies/${societyId}/admins/${adminId}/resend-invitation`)
