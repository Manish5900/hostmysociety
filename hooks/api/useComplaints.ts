"use client"

import { useFetch } from "@/hooks/query/useFetch"
import { useMutation, type InvalidateKey } from "@/hooks/query/useMutation"
import { COMPLAINT_QUERY } from "@/lib/constants/query-keys"
import {
  getComplaints,
  raiseComplaint,
  updateComplaint,
  type ComplaintListParams,
} from "@/lib/services/complaint.service"
import type { RaiseComplaintInput, UpdateComplaintValues } from "@/lib/validations/complaint"

const allComplaintLists: InvalidateKey = (key) => Array.isArray(key) && key[0] === COMPLAINT_QUERY.LIST

export function useComplaints(params: ComplaintListParams) {
  const { data, error, isLoading, isValidating, mutate } = useFetch(
    [COMPLAINT_QUERY.LIST, params] as const,
    ([, query]) => getComplaints(query),
    { keepPrevious: true }
  )
  return { complaints: data?.data, totalPages: data?.totalPages ?? 1, isLoading, isValidating, error, mutate }
}

export function useRaiseComplaint() {
  const { trigger, isMutating } = useMutation(
    COMPLAINT_QUERY.RAISE,
    (_key: string, { arg }: { arg: RaiseComplaintInput }) => raiseComplaint(arg),
    { invalidateKeys: [allComplaintLists] }
  )
  return { raiseComplaint: trigger, isRaising: isMutating }
}

export function useUpdateComplaint() {
  const { trigger, isMutating } = useMutation(
    COMPLAINT_QUERY.UPDATE,
    (
      _key: string,
      { arg }: { arg: { complaintId: string; values: Partial<UpdateComplaintValues> & Pick<UpdateComplaintValues, "action"> } }
    ) => updateComplaint(arg.complaintId, arg.values),
    { invalidateKeys: [allComplaintLists] }
  )
  return { updateComplaint: trigger, isUpdating: isMutating }
}
