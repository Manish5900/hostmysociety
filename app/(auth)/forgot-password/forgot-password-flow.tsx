"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon, MailCheckIcon } from "lucide-react"
import { toast } from "sonner"
import { AuthShell } from "@/components/auth/auth-shell"
import { FormField } from "@/components/auth/form-field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { useForgotPassword, useSetPassword, useVerifyOtp } from "@/hooks/api/useAuth"
import { ApiClientError } from "@/lib/api-client"
import {
  forgotEmailSchema,
  otpSchema,
  resetPasswordSchema,
  type ForgotEmailValues,
  type OtpValues,
  type ResetPasswordValues,
} from "@/lib/validations/auth"

type Step = "email" | "otp" | "reset"

const errorMessage = (e: unknown) => (e instanceof ApiClientError ? e.message : "Something went wrong")

const copy: Record<Step, { title: string; description: string }> = {
  email: {
    title: "Forgot password?",
    description: "Enter your email and we'll send you a verification code.",
  },
  otp: {
    title: "Verify your email",
    description: "Enter the OTP which you have received in your email.",
  },
  reset: {
    title: "Set new password",
    description: "Choose a strong password for your account.",
  },
}

export function ForgotPasswordFlow() {
  const [step, setStep] = useState<Step>("email")
  const [email, setEmail] = useState("")
  const [resetToken, setResetToken] = useState("")

  return (
    <AuthShell
      title={copy[step].title}
      description={copy[step].description}
      footer={
        <Link href="/signin" className={buttonVariants({ variant: "link", size: "sm" })}>
          Back to sign in
        </Link>
      }
    >
      {step === "email" && (
        <EmailStep
          onDone={(value) => {
            setEmail(value)
            setStep("otp")
          }}
        />
      )}
      {step === "otp" && (
        <OtpStep
          email={email}
          onBack={() => setStep("email")}
          onDone={(token) => {
            setResetToken(token)
            setStep("reset")
          }}
        />
      )}
      {step === "reset" && <ResetStep resetToken={resetToken} />}
    </AuthShell>
  )
}

function SubmitButton({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" size="lg" className="h-10 w-full text-sm" disabled={loading}>
      {loading && <Loader2Icon className="animate-spin" />}
      {children}
    </Button>
  )
}

function EmailStep({ onDone }: { onDone: (email: string) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotEmailValues>({
    resolver: zodResolver(forgotEmailSchema),
    defaultValues: { email: "" },
  })

  const { sendOtp } = useForgotPassword()

  async function onSubmit({ email }: ForgotEmailValues) {
    try {
      await sendOtp(email)
      toast.success("OTP sent", { description: `Check ${email}` })
      onDone(email)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={errors.email?.message}
        {...register("email")}
      />
      <SubmitButton loading={isSubmitting}>{isSubmitting ? "Sending…" : "Send OTP"}</SubmitButton>
    </form>
  )
}

function OtpStep({ email, onBack, onDone }: { email: string; onBack: () => void; onDone: (resetToken: string) => void }) {
  const {
    control,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OtpValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: "" },
  })
  const { verifyOtp } = useVerifyOtp()
  const { sendOtp, isSending: resending } = useForgotPassword()

  async function onSubmit({ otp }: OtpValues) {
    try {
      const resetToken = await verifyOtp({ email, otp })
      onDone(resetToken)
    } catch (error) {
      setError("otp", { message: errorMessage(error) })
    }
  }

  async function resend() {
    try {
      await sendOtp(email)
      toast.success("A new OTP has been sent")
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <Alert>
        <MailCheckIcon />
        <AlertDescription>
          Enter the OTP which you have received in your email{" "}
          <span className="font-medium text-foreground">{email}</span>.
        </AlertDescription>
      </Alert>
      <Field data-invalid={!!errors.otp}>
        <FieldLabel htmlFor="otp">One-time password</FieldLabel>
        <Controller
          control={control}
          name="otp"
          render={({ field }) => (
            <InputOTP
              id="otp"
              maxLength={6}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              containerClassName="justify-center"
            >
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} aria-invalid={!!errors.otp} className="size-10 text-base" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          )}
        />
        {errors.otp && <FieldError className="text-center">{errors.otp.message}</FieldError>}
      </Field>
      <SubmitButton loading={isSubmitting}>{isSubmitting ? "Verifying…" : "Verify OTP"}</SubmitButton>
      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Change email
        </Button>
        <Button type="button" variant="link" size="sm" onClick={resend} disabled={resending}>
          {resending ? "Sending…" : "Resend OTP"}
        </Button>
      </div>
    </form>
  )
}

function ResetStep({ resetToken }: { resetToken: string }) {
  const router = useRouter()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  })

  const { setPassword } = useSetPassword()

  async function onSubmit(values: ResetPasswordValues) {
    try {
      await setPassword({ resetToken, ...values })
      toast.success("Password updated", { description: "Sign in with your new password." })
      router.push("/signin")
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <FormField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        error={errors.password?.message}
        {...register("password")}
      />
      <FormField
        id="confirmPassword"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        error={errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />
      <SubmitButton loading={isSubmitting}>{isSubmitting ? "Updating…" : "Reset password"}</SubmitButton>
    </form>
  )
}
