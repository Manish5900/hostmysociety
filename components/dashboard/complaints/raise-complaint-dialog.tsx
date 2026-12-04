"use client"

import { Controller, useForm, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Radio as RadioPrimitive } from "@base-ui/react/radio"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"
import { COMPLAINT_CATEGORY_ICONS } from "@/components/dashboard/complaints/complaint-meta"
import { FormField } from "@/components/auth/form-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { RadioGroup } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import { useRaiseComplaint } from "@/hooks/api/useComplaints"
import { ApiClientError } from "@/lib/api-client"
import {
  COMPLAINT_CATEGORY,
  COMPLAINT_CATEGORY_HINTS,
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_CATEGORY_SHORT,
  COMPLAINT_PRIORITY,
  COMPLAINT_PRIORITY_LABELS,
} from "@/lib/constants/complaints"
import { formatHouse } from "@/lib/constants/requests"
import { houseKey, type HouseRef } from "@/lib/houses"
import { cn } from "@/lib/utils"
import { raiseComplaintSchema, type RaiseComplaintInput, type RaiseComplaintValues } from "@/lib/validations/complaint"

type RaiseComplaintDialogProps = {
  /** The raiser's houses; the complaint is about one of them or a common area. */
  houses: readonly HouseRef[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Raise a complaint: pick a topic, describe it, say where. Remount (new `key`) to start blank. */
export function RaiseComplaintDialog({ houses, open, onOpenChange }: RaiseComplaintDialogProps) {
  const { raiseComplaint } = useRaiseComplaint()
  const {
    control,
    register,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RaiseComplaintInput, unknown, RaiseComplaintValues>({
    resolver: zodResolver(raiseComplaintSchema),
    defaultValues: {
      category: undefined,
      title: "",
      description: "",
      priority: COMPLAINT_PRIORITY.MEDIUM,
      // Most complaints are about the raiser's own (only) house.
      house: houses.length === 1 ? houseKey(houses[0]) : "",
    },
  })

  async function onSubmit(values: RaiseComplaintValues) {
    try {
      const { message } = await raiseComplaint(values)
      toast.success(message)
      onOpenChange(false)
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        toast.error("Something went wrong")
        return
      }
      for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
        if (messages?.[0]) setError(path as Path<RaiseComplaintInput>, { message: messages[0] }, { shouldFocus: true })
      }
      toast.error(error.message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      {/* Fixed-height column: header and footer stay put, only the body scrolls. */}
      <DialogContent className="flex max-h-[90svh] flex-col overflow-hidden sm:max-w-2xl">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col gap-4">
          <DialogHeader className="shrink-0">
            <DialogTitle>Raise a complaint</DialogTitle>
            <DialogDescription>Your society&apos;s admin and committee see it and update you on its status.</DialogDescription>
          </DialogHeader>

          {/* Scrolls on its own; edge-to-edge so the scrollbar sits at the dialog's side. */}
          <div className="-mx-4 grid min-h-0 flex-1 gap-5 overflow-y-auto px-4 py-1">

          <Controller
            control={control}
            name="category"
            render={({ field }) => (
              <FieldSet data-invalid={!!errors.category}>
                <FieldLegend variant="label">What is it about?</FieldLegend>
                <RadioGroup
                  name={field.name}
                  value={field.value ?? ""}
                  onValueChange={field.onChange}
                  aria-invalid={!!errors.category}
                  // Compact chips (title + short description): 2 per row on phones, 3 on wider dialogs.
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                >
                  {Object.values(COMPLAINT_CATEGORY).map((category) => {
                    const Icon = COMPLAINT_CATEGORY_ICONS[category]
                    return (
                      // The whole chip is the radio (keyboard: arrows move between topics).
                      <RadioPrimitive.Root
                        key={category}
                        value={category}
                        title={COMPLAINT_CATEGORY_HINTS[category]}
                        className={cn(
                          "group flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2 text-left outline-none transition-colors",
                          "hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                          "data-checked:border-primary data-checked:bg-primary/10"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2 text-sm group-data-checked:font-medium group-data-checked:text-primary dark:group-data-checked:text-brand-900">
                          <Icon className="size-4 shrink-0" />
                          <span className="truncate">{COMPLAINT_CATEGORY_LABELS[category]}</span>
                        </span>
                        <span className="truncate pl-6 text-xs text-muted-foreground">{COMPLAINT_CATEGORY_SHORT[category]}</span>
                      </RadioPrimitive.Root>
                    )
                  })}
                </RadioGroup>
                {errors.category && <FieldError>{errors.category.message}</FieldError>}
              </FieldSet>
            )}
          />

          <FormField id="complaint-title" label="Title" placeholder="e.g. Lift in B wing stuck on 3rd floor" error={errors.title?.message} {...register("title")} />

          <Field data-invalid={!!errors.description}>
            <FieldLabel htmlFor="complaint-description">Details (optional)</FieldLabel>
            <Textarea
              id="complaint-description"
              rows={4}
              maxLength={2000}
              placeholder="When did it start, where exactly, anything that helps fix it"
              {...register("description")}
            />
            {errors.description && <FieldError>{errors.description.message}</FieldError>}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.house}>
              <FieldLabel htmlFor="complaint-house">Where</FieldLabel>
              <NativeSelect id="complaint-house" className="w-full [&_select]:h-10" aria-invalid={!!errors.house} {...register("house")}>
                <NativeSelectOption value="">Common area / society</NativeSelectOption>
                {houses.map((house) => (
                  <NativeSelectOption key={houseKey(house)} value={houseKey(house)}>
                    My house {formatHouse(house.block, house.houseNumber)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {errors.house && <FieldError>{errors.house.message}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="complaint-priority">Priority</FieldLabel>
              <NativeSelect id="complaint-priority" className="w-full [&_select]:h-10" {...register("priority")}>
                {Object.values(COMPLAINT_PRIORITY).map((priority) => (
                  <NativeSelectOption key={priority} value={priority}>
                    {COMPLAINT_PRIORITY_LABELS[priority]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          </div>
          </div>

          <DialogFooter className="shrink-0">
            <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer" disabled={isSubmitting} />}>
              Cancel
            </DialogClose>
            <Button type="submit" className="cursor-pointer" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              Raise complaint
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
