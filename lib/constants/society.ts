export enum SocietyType {
  Apartment = "apartment",
  RowHouse = "row_house",
}

export const SOCIETY_TYPE_LABELS: Record<SocietyType, string> = {
  [SocietyType.Apartment]: "Apartment",
  [SocietyType.RowHouse]: "Row house / Bungalow",
}

export const SOCIETY_TYPE_OPTIONS = Object.values(SocietyType).map((value) => ({
  value,
  label: SOCIETY_TYPE_LABELS[value],
  description: value === SocietyType.Apartment ? "Buildings with multiple floors and multiple flats on each floor." : "Independent or connected houses, with each house having its own entrance and no shared apartment-style floors.",
}))

/** Admins a society may have when `adminAllowed` isn't set otherwise. Change per society in the database. */
export const DEFAULT_NO_OF_ADMIN_ALLOWED = 2

/** Most admins that can be added while onboarding a society. */
export const MAX_ONBOARDING_ADMINS = 2
