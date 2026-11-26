"use client"

import { useState } from "react"
import { useFieldArray, useWatch, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form"
import { PlusIcon, Trash2Icon, WandSparklesIcon } from "lucide-react"
import { FormField } from "@/components/auth/form-field"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { SocietyType } from "@/lib/constants/society"
import type { SocietyFormInput } from "@/lib/validations/admin"

type BlockFieldsProps = {
  index: number
  societyType: SocietyType
  control: Control<SocietyFormInput>
  register: UseFormRegister<SocietyFormInput>
  errors: FieldErrors<SocietyFormInput>
  onRemove?: () => void
}

const toCount = (value: unknown) => (Number.isFinite(value) ? Number(value) : 0)

/** Houses in a block as currently entered: floors for apartments, the block's own count for row houses. */
export const blockHouses = (type: SocietyType, block: SocietyFormInput["blocks"][number] | undefined) =>
  type === SocietyType.RowHouse
    ? toCount(block?.totalHouses)
    : (block?.floors ?? []).reduce((total, floor) => total + toCount(floor.totalHouses), 0)

/**
 * One block. Apartments: name plus a dynamic list of floors (floor 0 = ground floor).
 * Row houses / bungalows: name plus the number of houses, no floors.
 */
export function BlockFields({ index, societyType, control, register, errors, onRemove }: BlockFieldsProps) {
  const isApartment = societyType === SocietyType.Apartment
  const { fields, append, remove, replace } = useFieldArray({ control, name: `blocks.${index}.floors` })
  const block = useWatch({ control, name: `blocks.${index}` })
  const floors = block?.floors
  const blockErrors = errors.blocks?.[index]
  const floorsError = blockErrors?.floors?.message ?? blockErrors?.floors?.root?.message

  // Quick fill: N floors starting at ground, each with the same number of houses.
  const [floorCount, setFloorCount] = useState("")
  const [housesPerFloor, setHousesPerFloor] = useState("")
  const canGenerate = Number(floorCount) >= 1 && Number(floorCount) <= 100 && Number(housesPerFloor) >= 0 && housesPerFloor !== ""

  function generateFloors() {
    replace(
      Array.from({ length: Number(floorCount) }, (_, floorNumber) => ({
        floorNumber,
        totalHouses: Number(housesPerFloor),
      }))
    )
  }

  function addFloor() {
    const last = floors?.at(-1)
    append({
      floorNumber: Number.isFinite(last?.floorNumber) ? Number(last?.floorNumber) + 1 : 0,
      totalHouses: Number.isFinite(last?.totalHouses) ? Number(last?.totalHouses) : 0,
    })
  }

  return (
    <Card size="sm" className="bg-muted/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Block {index + 1}
          <Badge variant="secondary">{blockHouses(societyType, block)} houses</Badge>
        </CardTitle>
        {onRemove && (
          <CardAction>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove block ${index + 1}`} onClick={onRemove}>
              <Trash2Icon />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={isApartment ? undefined : "grid gap-4 sm:grid-cols-2"}>
          <FormField
            id={`blocks-${index}-name`}
            label={isApartment ? "Block / Wing name" : "Block / Wing name (optional)"}
            placeholder="e.g. A"
            error={blockErrors?.name?.message}
            {...register(`blocks.${index}.name`)}
          />
          {!isApartment && (
            <FormField
              id={`blocks-${index}-totalHouses`}
              label="Number of houses"
              type="number"
              min={0}
              placeholder="20"
              error={blockErrors?.totalHouses?.message}
              {...register(`blocks.${index}.totalHouses`, { valueAsNumber: true })}
            />
          )}
        </div>

        {isApartment && (
          <>
            <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed p-3">
              <Field className="w-28">
                <FieldLabel htmlFor={`blocks-${index}-floor-count`}>Floors</FieldLabel>
                <Input
                  id={`blocks-${index}-floor-count`}
                  type="number"
                  min={1}
                  max={100}
                  placeholder="10"
                  value={floorCount}
                  onChange={(event) => setFloorCount(event.target.value)}
                />
              </Field>
              <Field className="w-36">
                <FieldLabel htmlFor={`blocks-${index}-houses-per-floor`}>Houses per floor</FieldLabel>
                <Input
                  id={`blocks-${index}-houses-per-floor`}
                  type="number"
                  min={0}
                  placeholder="4"
                  value={housesPerFloor}
                  onChange={(event) => setHousesPerFloor(event.target.value)}
                />
              </Field>
              <Button type="button" variant="secondary" disabled={!canGenerate} onClick={generateFloors}>
                <WandSparklesIcon />
                Generate floors
              </Button>
              <p className="basis-full text-xs text-muted-foreground">
                Replaces the floors below with ground floor + {Math.max(Number(floorCount) - 1, 0) || "N"} upper floors.
              </p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_1fr_2rem] gap-2 text-xs font-medium text-muted-foreground">
                <span>Floor no. (0 = ground)</span>
                <span>Houses</span>
              </div>
              {fields.map((field, floorIndex) => {
                const floorErrors = blockErrors?.floors?.[floorIndex]
                return (
                  <div key={field.id} className="grid grid-cols-[1fr_1fr_2rem] items-start gap-2">
                    <Field data-invalid={!!floorErrors?.floorNumber}>
                      <Input
                        type="number"
                        min={0}
                        aria-label={`Block ${index + 1} floor ${floorIndex + 1} number`}
                        aria-invalid={!!floorErrors?.floorNumber}
                        {...register(`blocks.${index}.floors.${floorIndex}.floorNumber`, { valueAsNumber: true })}
                      />
                      <FieldError errors={[floorErrors?.floorNumber]} />
                    </Field>
                    <Field data-invalid={!!floorErrors?.totalHouses}>
                      <Input
                        type="number"
                        min={0}
                        aria-label={`Block ${index + 1} floor ${floorIndex + 1} houses`}
                        aria-invalid={!!floorErrors?.totalHouses}
                        {...register(`blocks.${index}.floors.${floorIndex}.totalHouses`, { valueAsNumber: true })}
                      />
                      <FieldError errors={[floorErrors?.totalHouses]} />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="mt-1"
                      aria-label={`Remove floor ${floorIndex + 1}`}
                      disabled={fields.length === 1}
                      onClick={() => remove(floorIndex)}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                )
              })}
              {floorsError && <FieldError>{floorsError}</FieldError>}
              <Button type="button" variant="outline" size="sm" onClick={addFloor}>
                <PlusIcon />
                Add floor
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
