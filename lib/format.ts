import { APP_TIME_ZONE } from "@/lib/constants/app"

// All in IST (see APP_TIME_ZONE), so server and browser render the same text.
const timeZone = APP_TIME_ZONE
const dayMonth = new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" })
const dayMonthYear = new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short", year: "numeric" })
const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true })
const year = new Intl.DateTimeFormat("en-IN", { timeZone, year: "numeric" })

/** "2 Dec, 3:23 PM" in IST (the year is added when it isn't the current one: "2 Dec 2025, 3:23 PM"). */
export function formatDateTime(value: string | Date) {
  const date = new Date(value)
  const day = year.format(date) === year.format(new Date()) ? dayMonth : dayMonthYear
  return `${day.format(date)}, ${time.format(date)}`
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
]

/** "just now", "10 minutes ago", "yesterday", "3 weeks ago". */
export function timeAgo(value: string | Date) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000)
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit)
  }
  return "just now"
}

/** "1 Dec 2026" for a calendar date (an ISO date "2026-12-01" or a Date), in IST. */
export function formatDate(value: string | Date) {
  return dayMonthYear.format(new Date(value))
}

const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })

/** Today's date in IST as "YYYY-MM-DD" (for comparing calendar dates). */
export const todayIso = () => isoDay.format(new Date())

/** The IST calendar day of a date as "YYYY-MM-DD" (e.g. to fill a date picker). */
export const toIsoDay = (value: string | Date) => isoDay.format(new Date(value))
