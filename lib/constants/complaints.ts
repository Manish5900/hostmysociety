/** What a complaint is about, stored in `complaints.category`. */
export const COMPLAINT_CATEGORY = {
  WATER: "water",
  ELECTRICITY: "electricity",
  LIFT: "lift",
  SECURITY: "security",
  CLEANING: "cleaning",
  GARBAGE: "garbage",
  PLUMBING: "plumbing",
  PARKING: "parking",
  NOISE: "noise",
  PEST_CONTROL: "pest_control",
  GARDEN: "garden",
  COMMON_AREA: "common_area",
  MAINTENANCE: "maintenance",
  OTHER: "other",
} as const

export type ComplaintCategory = (typeof COMPLAINT_CATEGORY)[keyof typeof COMPLAINT_CATEGORY]

export const COMPLAINT_CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  water: "Water supply",
  electricity: "Electricity",
  lift: "Lift",
  security: "Security",
  cleaning: "Cleaning & housekeeping",
  garbage: "Garbage collection",
  plumbing: "Plumbing & leakage",
  parking: "Parking",
  noise: "Noise & disturbance",
  pest_control: "Pest control",
  garden: "Garden & landscaping",
  common_area: "Common area & clubhouse",
  maintenance: "Maintenance & repairs",
  other: "Other",
}

/** One-line hint shown under each topic in the raise form. */
export const COMPLAINT_CATEGORY_HINTS: Record<ComplaintCategory, string> = {
  water: "No water, low pressure, dirty water, tank overflow",
  electricity: "Power cut, common lights, meter, wiring",
  lift: "Lift stuck, not working, noise, door issue",
  security: "Guards, gate, visitors, CCTV, theft",
  cleaning: "Stairs, corridors, lobby, washrooms",
  garbage: "Not collected, overflowing bins",
  plumbing: "Leaks, seepage, drainage, blocked pipes",
  parking: "Wrong parking, blocked spot, vehicle issue",
  noise: "Loud music, construction, pets",
  pest_control: "Mosquitoes, rodents, termites",
  garden: "Trees, plants, garden upkeep",
  common_area: "Clubhouse, gym, play area, terrace",
  maintenance: "Repairs, paint, broken fixtures",
  other: "Anything else",
}

/** Very short description shown under each topic chip (fits one line). */
export const COMPLAINT_CATEGORY_SHORT: Record<ComplaintCategory, string> = {
  water: "No water, low pressure",
  electricity: "Power cut, lights",
  lift: "Stuck, not working",
  security: "Guards, gate, CCTV",
  cleaning: "Stairs, lobby, corridors",
  garbage: "Not collected, bins",
  plumbing: "Leaks, drainage",
  parking: "Wrong or blocked parking",
  noise: "Loud music, construction",
  pest_control: "Mosquitoes, rodents",
  garden: "Trees, plants",
  common_area: "Clubhouse, gym, terrace",
  maintenance: "Repairs, broken fixtures",
  other: "Anything else",
}

export const COMPLAINT_STATUS = {
  OPEN: "open",
  IN_PROGRESS: "in_progress",
  RESOLVED: "resolved",
  CLOSED: "closed",
} as const

export type ComplaintStatus = (typeof COMPLAINT_STATUS)[keyof typeof COMPLAINT_STATUS]

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
}

export const COMPLAINT_PRIORITY = { LOW: "low", MEDIUM: "medium", HIGH: "high" } as const
export type ComplaintPriority = (typeof COMPLAINT_PRIORITY)[keyof typeof COMPLAINT_PRIORITY]
export const COMPLAINT_PRIORITY_LABELS: Record<ComplaintPriority, string> = { low: "Low", medium: "Medium", high: "High" }

/** Entries in a complaint's log. */
export const COMPLAINT_LOG_ACTION = {
  CREATED: "created",
  STATUS: "status",
  REOPENED: "reopened",
  WITHDRAWN: "withdrawn",
} as const
export type ComplaintLogAction = (typeof COMPLAINT_LOG_ACTION)[keyof typeof COMPLAINT_LOG_ACTION]
