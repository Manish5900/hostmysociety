"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { Button, buttonVariants } from "@/components/ui/button"
import { useSignIn } from "@/hooks/api/useAuth"
import { ApiClientError } from "@/lib/api-client"
import { hasDashboardAccess, homePath } from "@/lib/constants/roles"
import { signInSchema, type SignInValues } from "@/lib/validations/auth"

export function SignInForm() {
  const router = useRouter()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  })

  const { signIn } = useSignIn()

  async function onSubmit(values: SignInValues) {
    try {
      const user = await signIn(values)
      toast.success("Signed in")
      router.push(hasDashboardAccess(user.role) ? homePath(user.role) : "/")
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Something went wrong")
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
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        error={errors.password?.message}
        labelAction={
          <Link href="/forgot-password" className={buttonVariants({ variant: "link", size: "sm", className: "h-auto p-0" })}>
            Forgot password?
          </Link>
        }
        {...register("password")}
      />
      <Button type="submit" size="lg" className="h-10 w-full text-sm" disabled={isSubmitting}>
        {isSubmitting && <Loader2Icon className="animate-spin" />}
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  )
}
