"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useMutation } from "@/hooks/query/useMutation"
import { AUTH_QUERY } from "@/lib/constants/query-keys"
import {
  changePassword,
  sendForgotPasswordOtp,
  setPassword,
  signIn,
  signOut,
  signUp,
  verifyOtp,
} from "@/lib/services/auth.service"
import type { ChangePasswordValues, ResetPasswordValues, SignInValues, SignUpValues } from "@/lib/validations/auth"

export function useSignIn() {
  const { trigger, isMutating } = useMutation(
    AUTH_QUERY.SIGN_IN,
    (_key: string, { arg }: { arg: SignInValues }) => signIn(arg).then((res) => res.user)
  )
  return { signIn: trigger, isSigningIn: isMutating }
}

export function useSignUp() {
  const { trigger, isMutating } = useMutation(
    AUTH_QUERY.SIGN_UP,
    (_key: string, { arg }: { arg: SignUpValues }) => signUp(arg)
  )
  return { signUp: trigger, isSigningUp: isMutating }
}

export function useSignOut() {
  const queryClient = useQueryClient()
  const { trigger, isMutating } = useMutation(AUTH_QUERY.SIGN_OUT, async () => {
    await signOut()
    // Drop every cached response so the next user never sees the previous user's data.
    queryClient.clear()
  })
  return { signOut: trigger, isSigningOut: isMutating }
}

/** Sends or resends the password reset OTP. */
export function useForgotPassword() {
  const { trigger, isMutating } = useMutation(
    AUTH_QUERY.FORGOT_PASSWORD,
    (_key: string, { arg }: { arg: string }) => sendForgotPasswordOtp(arg)
  )
  return { sendOtp: trigger, isSending: isMutating }
}

export function useVerifyOtp() {
  const { trigger, isMutating } = useMutation(
    AUTH_QUERY.VERIFY_OTP,
    (_key: string, { arg }: { arg: { email: string; otp: string } }) => verifyOtp(arg).then((res) => res.resetToken)
  )
  return { verifyOtp: trigger, isVerifying: isMutating }
}

export function useSetPassword() {
  const { trigger, isMutating } = useMutation(
    AUTH_QUERY.SET_PASSWORD,
    (_key: string, { arg }: { arg: ResetPasswordValues & { resetToken: string } }) => setPassword(arg)
  )
  return { setPassword: trigger, isSaving: isMutating }
}

export function useChangePassword() {
  const { trigger, isMutating } = useMutation(
    AUTH_QUERY.CHANGE_PASSWORD,
    (_key: string, { arg }: { arg: ChangePasswordValues }) => changePassword(arg)
  )
  return { changePassword: trigger, isChanging: isMutating }
}
