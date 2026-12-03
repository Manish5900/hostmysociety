"use client"

import { Controller, useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { missingBlockIndex, MoreHousesFields } from "@/components/shared/more-houses-fields"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useJoinSociety } from "@/hooks/api/useMembers"
import { ApiClientError } from "@/lib/api-client"
import { HOUSE_ROLES, USER_ROLE_LABELS } from "@/lib/constants/roles"
import { joinSocietySchema, type JoinSocietyInput, type JoinSocietyValues } from "@/lib/validations/join"

type JoinFormProps = {
  code: string
  /** The society's named blocks; empty for societies without them (block is then typed in, optional). */
  blocks: string[]
  /** Called with what was sent once the request is created. */
  onDone: (values: JoinSocietyValues) => void
}

export function JoinForm({ code, blocks, onDone }: JoinFormProps) {
  const { join } = useJoinSociety(code)
  const {
    register,
    control,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<JoinSocietyInput, unknown, JoinSocietyValues>({
    resolver: zodResolver(joinSocietySchema),
    defaultValues: { firstName: "", lastName: "", email: "", block: "", houseNumber: "", moreHouses: [] },
  })
  const blockItems = blocks.map((block) => ({ value: block, label: block }))

  async function onSubmit(values: JoinSocietyValues) {
    const missing = missingBlockIndex(blocks, values.moreHouses)
    if (missing >= 0) {
      setError(`moreHouses.${missing}.block`, { message: "Select a block/wing" }, { shouldFocus: true })
      return
    }
    try {
      await join(values)
      onDone(values)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0]) setError(path as Path<JoinSocietyInput>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <FormField id="firstName" label="First name" autoComplete="given-name" placeholder="Jane" error={errors.firstName?.message} {...register("firstName")} />
        <FormField id="lastName" label="Last name" autoComplete="family-name" placeholder="Doe" error={errors.lastName?.message} {...register("lastName")} />
      </div>
      <FormField id="email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email?.message} {...register("email")} />

      <FieldSet data-invalid={!!errors.role}>
        <FieldLegend variant="label">I am the</FieldLegend>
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
              {HOUSE_ROLES.map((role) => (
                <FieldLabel key={role} htmlFor={`role-${role}`}>
                  <Field orientation="horizontal">
                    <FieldTitle>{USER_ROLE_LABELS[role]}</FieldTitle>
                    <RadioGroupItem value={role} id={`role-${role}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          )}
        />
        {errors.role && <FieldError>{errors.role.message}</FieldError>}
      </FieldSet>

      <div className="grid grid-cols-2 gap-3">
        {blockItems.length > 0 ? (
          <Field data-invalid={!!errors.block}>
            <FieldLabel htmlFor="block">Block/Wing</FieldLabel>
            <Controller
              control={control}
              name="block"
              render={({ field }) => (
                <Select
                  name={field.name}
                  items={blockItems}
                  value={field.value || null}
                  onValueChange={(value) => field.onChange(value ?? "")}
                >
                  <SelectTrigger id="block" className="h-10 w-full" aria-invalid={!!errors.block} onBlur={field.onBlur}>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {blockItems.map((block) => (
                      <SelectItem key={block.value} value={block.value}>
                        {block.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.block && <FieldError>{errors.block.message}</FieldError>}
          </Field>
        ) : (
          <FormField id="block" label="Block/Wing (optional)" autoComplete="off" error={errors.block?.message} {...register("block")} />
        )}
        <FormField
          id="houseNumber"
          label="House number"
          autoComplete="off"
          placeholder="e.g. 204"
          error={errors.houseNumber?.message}
          {...register("houseNumber")}
        />
      </div>

      {/* Own or rent more than one house here? All go in one request. */}
      <div className="grid gap-3">
        <MoreHousesFields
          control={control}
          register={register}
          errors={errors}
          blocks={blocks}
          idPrefix="join-house"
          disabled={isSubmitting}
        />
      </div>

      <Button type="submit" size="lg" className="h-10 w-full text-sm" disabled={isSubmitting}>
        {isSubmitting && <Loader2Icon className="animate-spin" />}
        {isSubmitting ? "Sending…" : "Send for approval"}
      </Button>
    </form>
  )
}
