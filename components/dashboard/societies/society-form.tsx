"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Controller, useFieldArray, useForm, useWatch, type Path, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { InfoIcon, Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { FormField } from "@/components/auth/form-field"
import { BlockFields, blockHouses } from "@/components/dashboard/societies/block-fields"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldError, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useCreateSociety, useUpdateSociety } from "@/hooks/api/useSociety"
import { ApiClientError } from "@/lib/api-client"
import { INDIAN_STATES } from "@/lib/constants/app"
import { MAX_ONBOARDING_ADMINS, SOCIETY_TYPE_OPTIONS, SocietyType } from "@/lib/constants/society"
import { onboardSocietySchema, type SocietyFormInput, type SocietyFormValues } from "@/lib/validations/admin"
import { updateSocietySchema } from "@/lib/validations/society"

const emptyBlock = (): SocietyFormInput["blocks"][number] => ({
  name: "",
  floors: [{ floorNumber: 0, totalHouses: 0 }],
})
const emptyAdmin = () => ({ firstName: "", lastName: "", email: "" })

const createDefaults: SocietyFormInput = {
  name: "",
  regNumber: "",
  type: SocietyType.Apartment,
  address: { line1: "", line2: "", city: "", state: "", pincode: "" },
  contact: { email: "", phone: "" },
  blocks: [emptyBlock()],
  admins: [],
}

type SocietyFormProps =
  | { mode: "create" }
  | {
      mode: "edit"
      societyId: string
      initialValues: SocietyFormInput
      cancelHref: string
      /** Society admins: name, type, city, state and pincode are shown but only the super admin can change them. */
      restricted?: boolean
      /** Where to go after saving (default: the society's page). */
      afterSaveHref?: string
    }

/** Shared form for onboarding a new society (with admins) and editing an existing one. Status is changed from the actions menu. */
export function SocietyForm(props: SocietyFormProps) {
  const isEdit = props.mode === "edit"
  const restricted = isEdit && !!props.restricted
  // Edit returns to wherever the user came from (list or view page); create always returns to the list.
  const cancelHref = isEdit ? props.cancelHref : "/societies"
  const router = useRouter()
  const { createSociety } = useCreateSociety()
  const { updateSociety } = useUpdateSociety(isEdit ? props.societyId : "")
  const {
    control,
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SocietyFormInput, unknown, SocietyFormValues>({
    // Each mode validates with its API's schema; both parse into the shared form shape.
    resolver: (isEdit ? zodResolver(updateSocietySchema) : zodResolver(onboardSocietySchema)) as unknown as Resolver<
      SocietyFormInput,
      unknown,
      SocietyFormValues
    >,
    defaultValues: isEdit ? props.initialValues : createDefaults,
  })

  const blocks = useFieldArray({ control, name: "blocks" })
  const admins = useFieldArray({ control, name: "admins" })
  const watchedBlocks = useWatch({ control, name: "blocks" })
  const societyType = useWatch({ control, name: "type" }) ?? SocietyType.Apartment
  const totalHouses = (watchedBlocks ?? []).reduce((total, block) => total + blockHouses(societyType, block), 0)

  const stateValue = useWatch({ control, name: "address.state" })
  // Fields only the super admin may change, shown read-only to society admins.
  const lockedProps = restricted
    ? { readOnly: true, "aria-readonly": true, tabIndex: -1, className: "cursor-not-allowed bg-muted text-muted-foreground" }
    : {}

  const blocksError = errors.blocks?.message ?? errors.blocks?.root?.message
  const adminsError = errors.admins?.message ?? errors.admins?.root?.message

  async function onSubmit(values: SocietyFormValues) {
    try {
      if (isEdit) {
        await updateSociety(values)
        toast.success(`${values.name} updated`)
        router.push(props.afterSaveHref ?? `/societies/${props.societyId}`)
        router.refresh()
      } else {
        const { message, emailSent } = await createSociety(values)
        if (!emailSent) toast.warning(message)
        else toast.success(message)
        router.push("/societies")
      }
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      // Server field errors use form paths (e.g. `regNumber`, `admins.1.email`).
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0]) setError(path as Path<SocietyFormInput>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 md:space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Society details</CardTitle>
          <CardDescription>
            Basic information and address of the society.
            {restricted && " Name, type, city, state and pincode can only be changed by the super admin."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <FieldSet className="sm:col-span-2" data-invalid={!!errors.type}>
                <FieldLegend variant="label">Society type</FieldLegend>
                <RadioGroup
                  name={field.name}
                  value={field.value ?? ""}
                  onValueChange={field.onChange}
                  disabled={restricted}
                  className="grid gap-3 sm:grid-cols-2"
                  aria-invalid={!!errors.type}
                >
                  {SOCIETY_TYPE_OPTIONS.map((option) => (
                    <FieldLabel key={option.value} htmlFor={`type-${option.value}`}>
                      <Field orientation="horizontal">
                        <FieldContent>
                          <FieldTitle>
                            {option.label}
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <button
                                    type="button"
                                    aria-label={`About ${option.label}`}
                                    className="inline-flex text-muted-foreground hover:text-foreground"
                                  />
                                }
                              >
                                <InfoIcon className="size-3.5" />
                              </TooltipTrigger>
                              <TooltipContent>{option.description}</TooltipContent>
                            </Tooltip>
                          </FieldTitle>
                        </FieldContent>
                        <RadioGroupItem value={option.value} id={`type-${option.value}`} />
                      </Field>
                    </FieldLabel>
                  ))}
                </RadioGroup>
                {errors.type && <FieldError>{errors.type.message}</FieldError>}
              </FieldSet>
            )}
          />
          {/* Locked fields are read-only (not disabled) so their values are still sent; the server keeps them anyway. */}
          <FormField
            id="name"
            label="Society name"
            placeholder="Green Valley Residency"
            error={errors.name?.message}
            {...lockedProps}
            {...register("name")}
          />
          <FormField
            id="regNumber"
            label="Registration number (optional)"
            placeholder="MH/PN/HSG/1234"
            error={errors.regNumber?.message}
            {...register("regNumber")}
          />
          <FormField id="address-line1" label="Address line 1" error={errors.address?.line1?.message} {...register("address.line1")} />
          <FormField id="address-line2" label="Address line 2 (optional)" error={errors.address?.line2?.message} {...register("address.line2")} />
          <FormField id="address-city" label="City" error={errors.address?.city?.message} {...lockedProps} {...register("address.city")} />
          {restricted ? (
            <>
              <FormField
                id="address-state"
                label="State"
                value={INDIAN_STATES.find((state) => state.value === stateValue)?.label ?? stateValue ?? ""}
                {...lockedProps}
              />
              <input type="hidden" {...register("address.state")} />
            </>
          ) : (
          <Field data-invalid={!!errors.address?.state}>
            <FieldLabel htmlFor="address-state">State</FieldLabel>
            <NativeSelect
              id="address-state"
              className="w-full [&>select]:h-10"
              aria-invalid={!!errors.address?.state}
              {...register("address.state")}
            >
              <NativeSelectOption value="" disabled>
                Select state
              </NativeSelectOption>
              {INDIAN_STATES.map((state) => (
                <NativeSelectOption key={state.value} value={state.value}>
                  {state.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {errors.address?.state && <FieldError>{errors.address.state.message}</FieldError>}
          </Field>
          )}
          <FormField
            id="address-pincode"
            label="Pincode"
            inputMode="numeric"
            maxLength={6}
            error={errors.address?.pincode?.message}
            {...lockedProps}
            {...register("address.pincode")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contact</CardTitle>
          <CardDescription>
            Society office contact details.
            {!isEdit && " If no admin is added below, the email is required and becomes the admin sign-in."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="contact-email" label="Email" type="email" error={errors.contact?.email?.message} {...register("contact.email")} />
          <FormField
            id="contact-phone"
            label="Phone"
            type="tel"
            placeholder="+919876543210"
            error={errors.contact?.phone?.message}
            {...register("contact.phone")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {societyType === SocietyType.Apartment ? "Blocks & floors" : "Blocks / Wings"}
            <Badge>{totalHouses} houses total</Badge>
          </CardTitle>
          <CardDescription>
            {societyType === SocietyType.Apartment
              ? "Add each block or wing with its floors and number of houses per floor."
              : "Add each block or wing with its number of houses."}
          </CardDescription>
          <CardAction>
            <Button type="button" variant="outline" onClick={() => blocks.append(emptyBlock())}>
              <PlusIcon />
              Add block
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-2">
            {blocks.fields.map((field, index) => (
              <BlockFields
                key={field.id}
                index={index}
                societyType={societyType}
                control={control}
                register={register}
                errors={errors}
                onRemove={blocks.fields.length > 1 ? () => blocks.remove(index) : undefined}
              />
            ))}
          </div>
          {blocksError && <FieldError>{blocksError}</FieldError>}
        </CardContent>
      </Card>

      {!isEdit && (
        <Card>
          <CardHeader>
            <CardTitle>Admins (optional)</CardTitle>
            <CardDescription>
              Up to {MAX_ONBOARDING_ADMINS} admins. Each gets an email with their own password. Without admins, sign-in details go to the
              society contact email.
            </CardDescription>
            <CardAction>
              <Button
                type="button"
                variant="outline"
                disabled={admins.fields.length >= MAX_ONBOARDING_ADMINS}
                onClick={() => admins.append(emptyAdmin())}
              >
                <PlusIcon />
                Add admin
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4">
            {admins.fields.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No admins added. The society contact email will be used as the admin sign-in.
              </p>
            )}
            {admins.fields.map((field, index) => {
              const adminErrors = errors.admins?.[index]
              return (
                <div key={field.id} className="grid items-start gap-4 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_1.5fr_2rem]">
                  <FormField
                    id={`admins-${index}-firstName`}
                    label="First name"
                    autoComplete="off"
                    error={adminErrors?.firstName?.message}
                    {...register(`admins.${index}.firstName`)}
                  />
                  <FormField
                    id={`admins-${index}-lastName`}
                    label="Last name"
                    autoComplete="off"
                    error={adminErrors?.lastName?.message}
                    {...register(`admins.${index}.lastName`)}
                  />
                  <FormField
                    id={`admins-${index}-email`}
                    label="Email"
                    type="email"
                    autoComplete="off"
                    error={adminErrors?.email?.message}
                    {...register(`admins.${index}.email`)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="sm:mt-7"
                    aria-label={`Remove admin ${index + 1}`}
                    onClick={() => admins.remove(index)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              )
            })}
            {adminsError && <FieldError>{adminsError}</FieldError>}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2Icon className="animate-spin" />}
          {isEdit ? "Save changes" : "Onboard society"}
        </Button>
      </div>
    </form>
  )
}
