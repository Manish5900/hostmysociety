"use client"

import { PlusIcon, Trash2Icon } from "lucide-react"
import {
  useFieldArray,
  type ArrayPath,
  type Control,
  type FieldArray,
  type FieldErrors,
  type FieldValues,
  type Path,
  type UseFormRegister,
} from "react-hook-form"
import { FormField } from "@/components/auth/form-field"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { MAX_HOUSES_PER_REQUEST } from "@/lib/validations/request"

type HouseErrors = { block?: { message?: string }; houseNumber?: { message?: string } }

type MoreHousesFieldsProps<T extends FieldValues> = {
  /** The form must have `moreHouses: { block, houseNumber }[]`. */
  control: Control<T>
  register: UseFormRegister<T>
  errors: FieldErrors<T>
  /** The society's named blocks; empty shows a free-text (optional) block field. */
  blocks: readonly string[]
  /** Shown above each extra house: "House 2", "House 3", … */
  idPrefix: string
  disabled?: boolean
}

/**
 * Extra houses for the same person in one request (one approval, one email), with "Add another house".
 * The first house is the form's own block / house number fields.
 */
export function MoreHousesFields<T extends FieldValues>({
  control,
  register,
  errors,
  blocks,
  idPrefix,
  disabled,
}: MoreHousesFieldsProps<T>) {
  const name = "moreHouses" as ArrayPath<T>
  const { fields, append, remove } = useFieldArray({ control, name })
  const rowErrors = (errors as { moreHouses?: HouseErrors[] }).moreHouses
  const path = (index: number, field: "block" | "houseNumber") => `moreHouses.${index}.${field}` as Path<T>

  return (
    <>
      {fields.map((field, index) => {
        const error = rowErrors?.[index]
        return (
          <div key={field.id} className="grid gap-3 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">House {index + 2}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="cursor-pointer text-muted-foreground hover:text-destructive"
                aria-label={`Remove house ${index + 2}`}
                disabled={disabled}
                onClick={() => remove(index)}
              >
                <Trash2Icon />
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {blocks.length > 0 ? (
                <Field data-invalid={!!error?.block}>
                  <FieldLabel htmlFor={`${idPrefix}-${index}-block`}>Block/Wing</FieldLabel>
                  <NativeSelect
                    id={`${idPrefix}-${index}-block`}
                    className="w-full [&_select]:h-10"
                    aria-invalid={!!error?.block}
                    {...register(path(index, "block"))}
                  >
                    <NativeSelectOption value="" disabled>
                      Select
                    </NativeSelectOption>
                    {blocks.map((block) => (
                      <NativeSelectOption key={block} value={block}>
                        {block}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {error?.block?.message && <FieldError>{error.block.message}</FieldError>}
                </Field>
              ) : (
                <FormField
                  id={`${idPrefix}-${index}-block`}
                  label="Block/Wing (optional)"
                  autoComplete="off"
                  error={error?.block?.message}
                  {...register(path(index, "block"))}
                />
              )}
              <FormField
                id={`${idPrefix}-${index}-number`}
                label="House number"
                autoComplete="off"
                placeholder="e.g. 204"
                error={error?.houseNumber?.message}
                {...register(path(index, "houseNumber"))}
              />
            </div>
          </div>
        )
      })}

      {fields.length < MAX_HOUSES_PER_REQUEST - 1 && (
        <Button
          type="button"
          variant="outline"
          className="cursor-pointer justify-self-start border-dashed"
          disabled={disabled}
          onClick={() =>
            append({ block: "", houseNumber: "" } as FieldArray<T, ArrayPath<T>>, {
              focusName: path(fields.length, blocks.length ? "block" : "houseNumber"),
            })
          }
        >
          <PlusIcon />
          Add another house
        </Button>
      )}
    </>
  )
}

/** Named blocks are required on every extra house; returns the index of the first one missing, or -1. */
export const missingBlockIndex = (blocks: readonly string[], moreHouses: readonly { block?: string }[] = []) =>
  blocks.length ? moreHouses.findIndex((house) => !house.block) : -1
