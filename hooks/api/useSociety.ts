"use client"

import { useFetch } from "@/hooks/query/useFetch"
import { useMutation, type InvalidateKey } from "@/hooks/query/useMutation"
import { SOCIETY_QUERY } from "@/lib/constants/query-keys"
import type { ManualSocietyStatus } from "@/lib/constants/config"
import {
  addSocietyAdmin,
  createSociety,
  getSocieties,
  resendAdminInvitation,
  updateSociety,
  updateSocietyAdmin,
  updateSocietyStatus,
  type SocietyListParams,
} from "@/lib/services/society.service"
import type { OnboardSocietyValues, SocietyAdminValues } from "@/lib/validations/admin"
import type { UpdateSocietyValues } from "@/lib/validations/society"

/** Every society list query, whatever its search/page. */
const allSocietyLists: InvalidateKey = (key) => Array.isArray(key) && key[0] === SOCIETY_QUERY.LIST

export function useSocieties(params: SocietyListParams) {
  const { data, error, isLoading, isValidating, mutate } = useFetch(
    [SOCIETY_QUERY.LIST, params] as const,
    ([, query]) => getSocieties(query),
    { keepPrevious: true }
  )

  return {
    societies: data?.data,
    total: data?.total ?? 0,
    totalPages: data?.totalPages ?? 1,
    isLoading,
    isValidating,
    error,
    mutate,
  }
}

export function useCreateSociety() {
  const { trigger, isMutating, error, data } = useMutation(
    SOCIETY_QUERY.CREATE,
    (_key: string, { arg }: { arg: OnboardSocietyValues }) => createSociety(arg),
    { invalidateKeys: [allSocietyLists] }
  )

  return { createSociety: trigger, isMutating, error, data }
}

export function useUpdateSociety(societyId: string) {
  const { trigger, isMutating } = useMutation(
    SOCIETY_QUERY.UPDATE,
    (_key: string, { arg }: { arg: UpdateSocietyValues }) => updateSociety(societyId, arg),
    { invalidateKeys: [allSocietyLists] }
  )

  return { updateSociety: trigger, isUpdating: isMutating }
}

export function useUpdateSocietyStatus(societyId: string) {
  const { trigger, isMutating } = useMutation(
    SOCIETY_QUERY.UPDATE_STATUS,
    (_key: string, { arg }: { arg: ManualSocietyStatus }) => updateSocietyStatus(societyId, arg),
    { invalidateKeys: [allSocietyLists] }
  )

  return { updateSocietyStatus: trigger, isUpdating: isMutating }
}

export function useAddSocietyAdmin(societyId: string) {
  const { trigger, isMutating } = useMutation(
    SOCIETY_QUERY.ADD_ADMIN,
    (_key: string, { arg }: { arg: SocietyAdminValues }) => addSocietyAdmin(societyId, arg),
    { invalidateKeys: [allSocietyLists] }
  )

  return { addAdmin: trigger, isAdding: isMutating }
}

export function useUpdateSocietyAdmin(societyId: string) {
  const { trigger, isMutating } = useMutation(
    SOCIETY_QUERY.UPDATE_ADMIN,
    (_key: string, { arg }: { arg: { adminId: string; values: SocietyAdminValues } }) =>
      updateSocietyAdmin(societyId, arg.adminId, arg.values),
    { invalidateKeys: [allSocietyLists] }
  )

  return { updateAdmin: trigger, isUpdating: isMutating }
}

export function useResendAdminInvitation(societyId: string) {
  const { trigger, isMutating } = useMutation(
    SOCIETY_QUERY.RESEND_ADMIN_INVITATION,
    (_key: string, { arg }: { arg: string }) => resendAdminInvitation(societyId, arg),
    { invalidateKeys: [allSocietyLists] }
  )

  return { resendInvitation: trigger, isResending: isMutating }
}
