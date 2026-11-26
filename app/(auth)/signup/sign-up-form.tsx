"use client"

import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { BLOCK_OPTIONS } from "@/lib/constants/blocks"
import { SIGNUP_ROLE_OPTIONS } from "@/lib/constants/roles"
import { useSignUp } from "@/hooks/api/useAuth"
import { ApiClientError } from "@/lib/api-client"
import { signUpSchema, type SignUpValues } from "@/lib/validations/auth"

export function SignUpForm() {
  const router = useRouter()
  const {
    register,
    control,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { firstName: "", lastName: "", email: "", block: "", houseNumber: "", password: "", confirmPassword: "" },
  })

  const { signUp } = useSignUp()

  async function onSubmit(values: SignUpValues) {
    try {
      await signUp(values)
      toast.success("Account created")
      router.push("/")
      router.refresh()
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409) {
        setError("email", { message: error.message })
        return
      }
      toast.error(error instanceof ApiClientError ? error.message : "Something went wrong")
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <FormField id="firstName" label="First name" autoComplete="given-name" placeholder="Jane" error={errors.firstName?.message} {...register("firstName")} />
        <FormField id="lastName" label="Last name" autoComplete="family-name" placeholder="Doe" error={errors.lastName?.message} {...register("lastName")} />
      </div>
      <FormField id="email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email?.message} {...register("email")} />
      <div className="grid grid-cols-2 gap-3">
        <Field data-invalid={!!errors.block}>
          <FieldLabel htmlFor="block">Block/Wing</FieldLabel>
          <Controller
            control={control}
            name="block"
            render={({ field }) => (
              <Select
                name={field.name}
                items={BLOCK_OPTIONS}
                value={field.value || null}
                onValueChange={(v) => field.onChange(v ?? "")}
              >
                <SelectTrigger id="block" className="h-10 w-full" aria-invalid={!!errors.block} onBlur={field.onBlur}>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {BLOCK_OPTIONS.map((b) => (
                    <SelectItem key={b.value} value={b.value}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.block && <FieldError>{errors.block.message}</FieldError>}
        </Field>
        <FormField
          id="houseNumber"
          label="House number"
          autoComplete="off"
          placeholder="e.g. 204"
          error={errors.houseNumber?.message}
          {...register("houseNumber")}
        />
      </div>
      <FieldSet data-invalid={!!errors.role}>
        <FieldLegend variant="label">Role</FieldLegend>
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <RadioGroup
              name={field.name}
              value={field.value ?? ""}
              onValueChange={field.onChange}
              className="grid-cols-2"
              aria-invalid={!!errors.role}
            >
              {SIGNUP_ROLE_OPTIONS.map((t) => (
                <FieldLabel key={t.value} htmlFor={`role-${t.value}`}>
                  <Field orientation="horizontal">
                    <FieldTitle>{t.label}</FieldTitle>
                    <RadioGroupItem value={t.value} id={`role-${t.value}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          )}
        />
        {errors.role && <FieldError>{errors.role.message}</FieldError>}
      </FieldSet>
      <FormField id="password" label="Password" type="password" autoComplete="new-password" placeholder="••••••••" error={errors.password?.message} {...register("password")} />
      <FormField id="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" placeholder="••••••••" error={errors.confirmPassword?.message} {...register("confirmPassword")} />
      <Button type="submit" size="lg" className="h-10 w-full text-sm" disabled={isSubmitting}>
        {isSubmitting && <Loader2Icon className="animate-spin" />}
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  )
}
