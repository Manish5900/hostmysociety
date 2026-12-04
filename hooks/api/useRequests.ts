"use client"

import { useFetch } from "@/hooks/query/useFetch"
import { useMutation, type InvalidateKey } from "@/hooks/query/useMutation"
import { MEMBER_QUERY, REQUEST_QUERY } from "@/lib/constants/query-keys"
import {
  editRequest,
  getMyHouses,
  getRequests,
  raiseRequest,
  requestHouse,
  reviewRequest,
  type RequestListParams,
} from "@/lib/services/request.service"
import type { EditRequestInput, HouseDetailsInput, RaiseRequestValues, ReviewRequestValues } from "@/lib/validations/request"

const allRequestLists: InvalidateKey = (key) => Array.isArray(key) && key[0] === REQUEST_QUERY.LIST
const allMemberLists: InvalidateKey = (key) => Array.isArray(key) && key[0] === MEMBER_QUERY.LIST
const myHouse = [REQUEST_QUERY.MY_HOUSE]

/** The signed-in user's verified houses (owners: with occupancy) and open/rejected house requests. */
export function useMyHouses() {
  const { data, error, isLoading, mutate } = useFetch([REQUEST_QUERY.MY_HOUSE] as const, () => getMyHouses())
  return { myHouses: data?.data, error, isLoading, mutate }
}

export function useRequestHouse() {
  const { trigger, isMutating } = useMutation(
    REQUEST_QUERY.REQUEST_HOUSE,
    (_key: string, { arg }: { arg: HouseDetailsInput }) => requestHouse(arg),
    { invalidateKeys: [myHouse, allRequestLists] }
  )
  return { requestHouse: trigger, isRequesting: isMutating }
}

export function useRequests(params: RequestListParams) {
  const { data, error, isLoading, isValidating, mutate } = useFetch(
    [REQUEST_QUERY.LIST, params] as const,
    ([, query]) => getRequests(query),
    { keepPrevious: true }
  )
  return { requests: data?.data, totalPages: data?.totalPages ?? 1, isLoading, isValidating, error, mutate }
}

/** Remove/change owner or tenant, occupancy change. */
export function useRaiseRequest() {
  const { trigger, isMutating } = useMutation(
    REQUEST_QUERY.RAISE,
    (_key: string, { arg }: { arg: RaiseRequestValues }) => raiseRequest(arg),
    { invalidateKeys: [allRequestLists, allMemberLists, myHouse] }
  )
  return { raiseRequest: trigger, isRaising: isMutating }
}

export function useEditRequest() {
  const { trigger, isMutating } = useMutation(
    REQUEST_QUERY.EDIT,
    (_key: string, { arg }: { arg: { requestId: string; values: EditRequestInput } }) => editRequest(arg.requestId, arg.values),
    { invalidateKeys: [allRequestLists, myHouse] }
  )
  return { editRequest: trigger, isEditing: isMutating }
}

export function useReviewRequest() {
  const { trigger, isMutating } = useMutation(
    REQUEST_QUERY.REVIEW,
    (_key: string, { arg }: { arg: { requestId: string; values: ReviewRequestValues } }) =>
      reviewRequest(arg.requestId, arg.values),
    // Approving can add, remove or change members.
    { invalidateKeys: [allRequestLists, allMemberLists, myHouse] }
  )
  return { reviewRequest: trigger, isReviewing: isMutating }
}
