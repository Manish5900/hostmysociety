"use client"

import { useFetch } from "@/hooks/query/useFetch"
import { useMutation, type InvalidateKey } from "@/hooks/query/useMutation"
import { MEMBER_QUERY } from "@/lib/constants/query-keys"
import {
  getJoinLink,
  getMembers,
  inviteMember,
  joinSociety,
  regenerateJoinLink,
  resendMemberInvitation,
  setJoinLinkEnabled,
  type MemberListParams,
} from "@/lib/services/member.service"
import type { JoinSocietyValues } from "@/lib/validations/join"
import type { InviteMemberValues } from "@/lib/validations/member"

/** Every members list query, whatever its society/search/page. */
const allMemberLists: InvalidateKey = (key) => Array.isArray(key) && key[0] === MEMBER_QUERY.LIST

/** Members of a society; pass `null` as the society to skip fetching. */
export function useMembers(societyId: string | null, params: MemberListParams) {
  const { data, error, isLoading, isValidating, mutate } = useFetch(
    societyId ? ([MEMBER_QUERY.LIST, societyId, params] as const) : null,
    ([, id, query]) => getMembers(id, query),
    { keepPrevious: true }
  )

  return {
    members: data?.data,
    total: data?.total ?? 0,
    totalPages: data?.totalPages ?? 1,
    isLoading,
    isValidating,
    error,
    mutate,
  }
}

/** The society is part of the argument, so the super admin can pick it in the invite form. */
export function useInviteMember() {
  const { trigger, isMutating } = useMutation(
    MEMBER_QUERY.INVITE,
    (_key: string, { arg }: { arg: { societyId: string; values: InviteMemberValues } }) =>
      inviteMember(arg.societyId, arg.values),
    { invalidateKeys: [allMemberLists] }
  )

  return { inviteMember: trigger, isInviting: isMutating }
}

export function useResendMemberInvitation(societyId: string) {
  const { trigger, isMutating } = useMutation(
    MEMBER_QUERY.RESEND_INVITATION,
    (_key: string, { arg }: { arg: string }) => resendMemberInvitation(societyId, arg),
    { invalidateKeys: [allMemberLists] }
  )

  return { resendInvitation: trigger, isResending: isMutating }
}

/** The society's self-registration link; pass `null` to skip fetching. */
export function useJoinLink(societyId: string | null) {
  const { data, error, isLoading } = useFetch(
    societyId ? ([MEMBER_QUERY.JOIN_LINK, societyId] as const) : null,
    ([, id]) => getJoinLink(id)
  )
  return { joinLink: data?.data, error, isLoading }
}

export function useUpdateJoinLink(societyId: string) {
  const invalidateKeys = [[MEMBER_QUERY.JOIN_LINK, societyId]]
  const toggle = useMutation(
    MEMBER_QUERY.UPDATE_JOIN_LINK,
    (_key: string, { arg }: { arg: boolean }) => setJoinLinkEnabled(societyId, arg),
    { invalidateKeys }
  )
  const regenerate = useMutation(MEMBER_QUERY.REGENERATE_JOIN_LINK, () => regenerateJoinLink(societyId), {
    invalidateKeys,
  })
  return {
    setEnabled: toggle.trigger,
    regenerate: regenerate.trigger,
    isUpdating: toggle.isMutating || regenerate.isMutating,
  }
}

/** Public self-registration through a join link. */
export function useJoinSociety(code: string) {
  const { trigger, isMutating } = useMutation(
    MEMBER_QUERY.JOIN,
    (_key: string, { arg }: { arg: JoinSocietyValues }) => joinSociety(code, arg)
  )
  return { join: trigger, isJoining: isMutating }
}
