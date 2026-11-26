import { apiPost } from "@/lib/api-client"
import type { ChangePasswordValues, ResetPasswordValues, SignInValues, SignUpValues } from "@/lib/validations/auth"

export type SignInResponse = { user: { role: string } }

export const signIn = (values: SignInValues) => apiPost<SignInResponse>("/api/auth/signin", values)

export const signUp = (values: SignUpValues) => apiPost("/api/auth/signup", values)

export const signOut = () => apiPost("/api/auth/signout")

/** Sends (or resends) the password reset OTP. */
export const sendForgotPasswordOtp = (email: string) => apiPost("/api/auth/forgot-password", { email })

export const verifyOtp = (values: { email: string; otp: string }) =>
  apiPost<{ resetToken: string }>("/api/auth/verify-otp", values)

export const setPassword = (values: ResetPasswordValues & { resetToken: string }) =>
  apiPost("/api/auth/set-password", values)

export const changePassword = (values: ChangePasswordValues) => apiPost("/api/auth/change-password", values)
