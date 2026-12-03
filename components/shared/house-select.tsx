"use client"

import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { formatHouse } from "@/lib/constants/requests"
import { houseKey, type HouseRef } from "@/lib/houses"

type HouseSelectProps = {
  id: string
  label?: string
  houses: readonly HouseRef[]
  /** A key from `houseKey`, or "" for none. */
  value: string
  onChange: (key: string) => void
  error?: string
}

/** Picks one of a member's houses (shown only when they have more than one). */
export function HouseSelect({ id, label = "House", houses, value, onChange, error }: HouseSelectProps) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        className="w-full [&_select]:h-10"
        aria-invalid={!!error}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <NativeSelectOption value="" disabled>
          Select a house
        </NativeSelectOption>
        {houses.map((house) => (
          <NativeSelectOption key={houseKey(house)} value={houseKey(house)}>
            {formatHouse(house.block, house.houseNumber)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

/** The only house's key when there's exactly one, else "" (the user picks). */
export const defaultHouseKey = (houses: readonly HouseRef[], preferred?: HouseRef | null) =>
  preferred ? houseKey(preferred) : houses.length === 1 ? houseKey(houses[0]) : ""
