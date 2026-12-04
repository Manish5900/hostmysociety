"use client"

import { useState } from "react"
import { CalendarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"

/** Local calendar date <-> "YYYY-MM-DD" (no time-zone shifts). */
const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
const fromIso = (value: string) => {
  const [y, m, d] = value.split("-").map(Number)
  return new Date(y, m - 1, d)
}

type DatePickerProps = {
  id: string
  label: string
  /** "YYYY-MM-DD", or "" for none. */
  value: string
  onChange: (value: string) => void
  /** Latest selectable day (e.g. today for a date that has already happened). */
  max?: Date
  description?: string
  error?: string
  placeholder?: string
}

/** A calendar date field: a button showing the date that opens a calendar. */
export function DatePicker({ id, label, value, onChange, max, description, error, placeholder = "Pick a date" }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selected = value ? fromIso(value) : undefined

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              aria-invalid={!!error}
              className={cn("h-10 w-full cursor-pointer justify-start font-normal", !value && "text-muted-foreground")}
            />
          }
        >
          <CalendarIcon />
          {value ? formatDate(`${value}T00:00:00+05:30`) : placeholder}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? max}
            captionLayout="dropdown"
            disabled={max ? { after: max } : undefined}
            endMonth={max}
            onSelect={(date) => {
              onChange(date ? toIso(date) : "")
              if (date) setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {description && !error && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}
