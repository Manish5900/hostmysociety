import { z } from "zod"
import { SIGNUP_ROLES } from "@/lib/constants/roles"

export const email = z
  .string()
  .trim()
  .min(1, "Email is required")
  .pipe(z.email("Enter a valid email address"))

export const firstName = z.string().trim().min(1, "First name is required").max(50, "Too long")
export const lastName = z.string().trim().min(1, "Last name is required").max(50, "Too long")

export const newPassword = z
  .string()
  .min(1, "Password is required")
  .min(8, "Password must be at least 8 characters")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[0-9]/, "Include at least one number")

const confirmPassword = z.string().min(1, "Please confirm your password")

const passwordsMatch = {
  message: "Passwords do not match",
  path: ["confirmPassword"],
}

export const signInSchema = z.object({
  email,
  password: z
    .string()
    .min(1, "Password is required")
    .min(8, "Password must be at least 8 characters"),
})

export const signUpSchema = z
  .object({
    firstName,
    lastName,
    email,
    block: z.string().min(1, "Select a block/wing"),
    houseNumber: z
      .string()
      .trim()
      .min(1, "House number is required")
      .max(5, "Too long")
      .regex(/^[A-Za-z0-9-]+$/, "Letters, numbers and - only"),
    role: z.enum(SIGNUP_ROLES, { error: "Select your role" }),
    password: newPassword,
    confirmPassword,
  })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch)

export const forgotEmailSchema = z.object({ email })

export const otpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
})

export const resetPasswordSchema = z
  .object({ password: newPassword, confirmPassword })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch)

export const verifyOtpSchema = z.object({ email, otp: otpSchema.shape.otp })

export const setPasswordSchema = z
  .object({
    resetToken: z.string().min(1, "Reset token is required"),
    password: newPassword,
    confirmPassword,
  })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch)

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword,
    confirmPassword,
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
  })

export type SignInValues = z.infer<typeof signInSchema>
export type SignUpValues = z.infer<typeof signUpSchema>
export type ForgotEmailValues = z.infer<typeof forgotEmailSchema>
export type OtpValues = z.infer<typeof otpSchema>
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
