import {
  formatHouse,
  OCCUPANCY,
  OCCUPANCY_LABELS,
  REQUEST_STATUS,
  REQUEST_TYPE,
  type Occupancy,
  type RequestStatus,
  type RequestType,
} from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { canonicalHouseKey, houseKey, requestHouses, sameHouse, type HouseRef } from "@/lib/houses"
import { generateSocietyHouses, type StructureHouse } from "@/lib/society-structure"
import { Request } from "@/models/request"
import { User } from "@/models/user"

type SocietyLike = {
  _id: unknown
  type: string
  blocks: readonly { name?: string | null; totalBlockHouses: number; floors: { floorNumber: number; totalHouses: number }[] }[]
}

const HOLDER_ROLES = [UserRole.Owner, UserRole.Admin, UserRole.CommitteeMember]
const isHolder = (role: string) => (HOLDER_ROLES as string[]).includes(role)

export type HousePerson = { id: string; fullName: string; email: string; role: UserRole }
export type HouseHolder = HousePerson & { occupancy: Occupancy | null }
export type HouseTenantInfo = HousePerson & { rentedFrom: string | null; invited: boolean }

export type RegistryHouse = {
  block: string
  houseNumber: string
  floor: number | null
  /** "A-101" */
  label: string
  /** URL-safe id for the detail page. */
  slug: string
  owner: HouseHolder | null
  /** More than one holder on record (made before "one owner per house"). */
  conflict: boolean
  tenants: HouseTenantInfo[]
  /** Residents' view: one of the viewer's own houses. */
  mine?: boolean
}

/** House id in URLs: "A|101" encoded. */
export const houseSlug = (house: HouseRef) => encodeURIComponent(houseKey(house))

/** Active owners / admins / committee members / tenants of the society, indexed by house. */
async function occupantsByHouse(societyId: unknown) {
  await connectDB()
  const members = await User.find({
    society: String(societyId),
    isActive: true,
    role: { $in: [...HOLDER_ROLES, UserRole.Tenant] },
    "houses.0": { $exists: true },
  })
    .select("firstName lastName email role houses lastLoginAt")
    .sort({ firstName: 1 })

  const index = new Map<string, { holders: HouseHolder[]; tenants: HouseTenantInfo[]; house: HouseRef }>()
  for (const member of members) {
    const person: HousePerson = { id: member._id.toString(), fullName: member.fullName, email: member.email, role: member.role as UserRole }
    for (const house of member.houses) {
      const key = canonicalHouseKey(house)
      const entry = index.get(key) ?? { holders: [], tenants: [], house: { block: house.block ?? "", houseNumber: house.houseNumber } }
      if (isHolder(member.role)) entry.holders.push({ ...person, occupancy: (house.occupancy as Occupancy | undefined) ?? null })
      else entry.tenants.push({ ...person, rentedFrom: house.rentedFrom?.toISOString() ?? null, invited: !member.lastLoginAt })
      index.set(key, entry)
    }
  }
  return index
}

const toRegistryHouse = (
  house: StructureHouse,
  occupants?: { holders: HouseHolder[]; tenants: HouseTenantInfo[] }
): RegistryHouse => ({
  ...house,
  label: formatHouse(house.block, house.houseNumber),
  slug: houseSlug(house),
  owner: occupants?.holders[0] ?? null,
  conflict: (occupants?.holders.length ?? 0) > 1,
  tenants: occupants?.tenants ?? [],
})

/**
 * Every house of the society (from its structure) with its owner and tenants, grouped by block and floor.
 * `others`: houses members have that the structure doesn't define (typos, old numbers, removed blocks).
 */
export async function listSocietyHouses(society: SocietyLike) {
  const structure = generateSocietyHouses(society.type, society.blocks)
  const occupants = await occupantsByHouse(society._id)
  const seen = new Set<string>()

  const blocks = structure.map((block) => ({
    block: block.block,
    floors: block.floors.map((floor) => ({
      floor: floor.floor,
      houses: floor.houses.map((house) => {
        const key = canonicalHouseKey(house)
        seen.add(key)
        return toRegistryHouse(house, occupants.get(key))
      }),
    })),
  }))

  const others = [...occupants.entries()]
    .filter(([key]) => !seen.has(key))
    .map(([, entry]) =>
      toRegistryHouse({ block: entry.house.block ?? "", houseNumber: entry.house.houseNumber, floor: null }, entry)
    )
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }))

  const all = [...blocks.flatMap((b) => b.floors.flatMap((f) => f.houses)), ...others]
  const summary = {
    total: blocks.reduce((n, b) => n + b.floors.reduce((m, f) => m + f.houses.length, 0), 0),
    withOwner: all.filter((h) => h.owner).length,
    rented: all.filter((h) => h.tenants.length > 0).length,
    vacant: all.filter((h) => h.owner?.occupancy === OCCUPANCY.VACANT).length,
    unassigned: all.filter((h) => !h.owner && !h.tenants.length).length,
  }
  return { blocks, others, summary }
}

export type SocietyHouses = Awaited<ReturnType<typeof listSocietyHouses>>

/**
 * What owners, tenants and other residents may see: house numbers only (no owners, tenants or occupancy),
 * with their own houses marked. Applied on the server so the details never reach their browser.
 */
export function redactForResident(data: SocietyHouses, ownHouses: readonly HouseRef[]): SocietyHouses {
  const strip = (house: RegistryHouse): RegistryHouse => ({
    ...house,
    owner: null,
    tenants: [],
    conflict: false,
    mine: ownHouses.some((own) => sameHouse(own, house)),
  })
  return {
    blocks: data.blocks.map((block) => ({
      ...block,
      floors: block.floors.map((floor) => ({ ...floor, houses: floor.houses.map(strip) })),
    })),
    // Houses outside the structure only matter to staff fixing them.
    others: [],
    summary: { total: data.summary.total, withOwner: 0, rented: 0, vacant: 0, unassigned: 0 },
  }
}

// ---------------------------------------------------------------- one house

type Populated = { _id: unknown; firstName: string; lastName: string; email: string; role: string } | null
const nameOf = (person?: { firstName?: string | null; lastName?: string | null } | null) =>
  `${person?.firstName ?? ""} ${person?.lastName ?? ""}`.trim()

export type HouseHistoryEntry = { at: string; title: string; detail: string | null }
export type Tenancy = { name: string; email: string; from: string | null; to: string | null; current: boolean }
export type HouseRequestItem = {
  id: string
  type: RequestType
  status: RequestStatus
  summary: string
  requestedBy: string
  createdAt: string
  reviewedAt: string | null
}

/**
 * Everything about one house: current owner and tenants, owner history (with transfer dates),
 * tenancies (from / to), occupancy history and every request that mentions it.
 * Histories are built from approved requests; houses set before requests were logged start at their current state.
 */
export async function getHouseDetail(society: SocietyLike, house: HouseRef) {
  const structure = generateSocietyHouses(society.type, society.blocks)
  const inStructure = structure
    .flatMap((b) => b.floors.flatMap((f) => f.houses))
    .find((item) => sameHouse(item, house))
  const occupants = (await occupantsByHouse(society._id)).get(canonicalHouseKey(house))
  if (!inStructure && !occupants) return null

  const current = toRegistryHouse(inStructure ?? { block: house.block ?? "", houseNumber: house.houseNumber, floor: null }, occupants)

  // Requests that mention the house (as its house, one of its houses, or the house being changed from).
  await connectDB()
  const blockPattern = new RegExp(`^${(house.block ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
  const candidates = await Request.find({
    society: String(society._id),
    ...(house.block ? { $or: [{ block: blockPattern }, { "houses.block": blockPattern }, { fromBlock: blockPattern }] } : {}),
  })
    .sort({ createdAt: 1 })
    .populate<{ user: Populated }>("user", "firstName lastName email role")
    .populate<{ requestedBy: Populated }>("requestedBy", "firstName lastName role")
  const fromHouse = (request: { fromBlock?: string | null; fromHouseNumber?: string | null }) =>
    request.fromHouseNumber ? { block: request.fromBlock, houseNumber: request.fromHouseNumber } : null
  const requests = candidates.filter(
    (request) => requestHouses(request).some((item) => sameHouse(item, house)) || sameHouse(fromHouse(request), house)
  )

  const approved = requests.filter((request) => request.status === REQUEST_STATUS.APPROVED)
  const when = (request: (typeof requests)[number]) => (request.reviewedAt ?? (request.get("createdAt") as Date)).toISOString()

  // Owner history
  const ownerHistory: HouseHistoryEntry[] = []
  // Tenancies, opened and closed in order
  const tenancies: Tenancy[] = []
  const openTenancy = (name: string, email: string, from: string | null) => {
    if (tenancies.some((t) => t.email === email && !t.to)) return
    tenancies.push({ name, email, from, to: null, current: false })
  }
  const closeTenancy = (email: string, to: string) => {
    const open = [...tenancies].reverse().find((t) => t.email === email && !t.to)
    if (open) open.to = to
  }
  const occupancyHistory: HouseHistoryEntry[] = []

  for (const request of approved) {
    const at = when(request)
    const person = request.person?.email ? { name: nameOf(request.person), email: request.person.email.toLowerCase() } : null
    const user = request.user ? { name: nameOf(request.user), email: request.user.email.toLowerCase(), role: request.user.role } : null
    const movedAway = sameHouse(fromHouse(request), house) && !requestHouses(request).some((item) => sameHouse(item, house))

    switch (request.type) {
      case REQUEST_TYPE.ADD_OWNER:
      case REQUEST_TYPE.ADD_ADMIN:
      case REQUEST_TYPE.ADD_COMMITTEE_MEMBER:
        if (person) ownerHistory.push({ at, title: `${person.name} became the owner`, detail: person.email })
        break
      case REQUEST_TYPE.ADD_TENANT:
        if (person) openTenancy(person.name, person.email, at)
        break
      case REQUEST_TYPE.HOUSE_ADD:
      case REQUEST_TYPE.HOUSE_CHANGE: {
        if (!user) break
        const holder = request.role ? isHolder(request.role) : isHolder(user.role)
        if (holder) {
          ownerHistory.push({
            at,
            title: movedAway ? `${user.name} moved to another house` : `${user.name} added as the owner (house details verified)`,
            detail: user.email,
          })
        } else if (movedAway) closeTenancy(user.email, at)
        else openTenancy(user.name, user.email, at)
        break
      }
      case REQUEST_TYPE.CHANGE_OWNER:
        ownerHistory.push({
          at: request.transferDate?.toISOString() ?? at,
          title: `Ownership transferred from ${user?.name ?? "previous owner"} to ${person?.name ?? "new owner"}`,
          detail: request.transferDate
            ? `Legal transfer date entered on the request; approved ${at.slice(0, 10)}`
            : "Approved",
        })
        break
      case REQUEST_TYPE.REMOVE_OWNER:
        if (user) ownerHistory.push({ at, title: `${user.name} removed as owner`, detail: request.note ?? null })
        break
      case REQUEST_TYPE.CHANGE_TENANT:
        if (user) closeTenancy(user.email, at)
        if (person) openTenancy(person.name, person.email, at)
        break
      case REQUEST_TYPE.REMOVE_TENANT:
        if (user) closeTenancy(user.email, at)
        break
      case REQUEST_TYPE.OCCUPANCY_CHANGE: {
        const label = (value?: string | null) => (value ? OCCUPANCY_LABELS[value as Occupancy] : "Not set")
        occupancyHistory.push({
          at,
          title: `${label(request.previousOccupancy)} → ${label(request.occupancy)}`,
          detail: person ? `Tenant: ${person.name} (${person.email})` : null,
        })
        if (person) openTenancy(person.name, person.email, request.rentedFrom?.toISOString() ?? at)
        break
      }
    }
  }

  // Tenants living there now (some may predate the request log).
  for (const tenant of current.tenants) {
    const email = tenant.email.toLowerCase()
    openTenancy(tenant.fullName, email, tenant.rentedFrom)
    const open = [...tenancies].reverse().find((t) => t.email === email && !t.to)
    if (open) {
      open.current = true
      if (tenant.rentedFrom) open.from = tenant.rentedFrom
    }
  }
  const requestItems: HouseRequestItem[] = [...requests].reverse().map((request) => ({
    id: String(request._id),
    type: request.type as RequestType,
    status: request.status as RequestStatus,
    summary: [
      request.user ? nameOf(request.user) : null,
      request.person?.email ? `→ ${nameOf(request.person)} (${request.person.email})` : null,
      request.occupancy ? `Occupancy: ${OCCUPANCY_LABELS[request.occupancy as Occupancy]}` : null,
    ]
      .filter(Boolean)
      .join(" "),
    requestedBy: request.requestedBy ? nameOf(request.requestedBy) : request.selfRegistered ? "Self-registered" : "Super Admin",
    createdAt: (request.get("createdAt") as Date).toISOString(),
    reviewedAt: request.reviewedAt?.toISOString() ?? null,
  }))

  return {
    house: current,
    ownerHistory: ownerHistory.sort((a, b) => b.at.localeCompare(a.at)),
    tenancies: tenancies.sort((a, b) => Number(b.current) - Number(a.current) || (b.from ?? "").localeCompare(a.from ?? "")),
    occupancyHistory: occupancyHistory.sort((a, b) => b.at.localeCompare(a.at)),
    requests: requestItems,
  }
}

export type HouseDetail = NonNullable<Awaited<ReturnType<typeof getHouseDetail>>>

// ---------------------------------------------------------------- all societies (super admin)

export type AllHousesStatus = "all" | "owned" | "rented" | "vacant" | "unassigned"
export type AllHousesRow = RegistryHouse & { society: { id: string; name: string } }

const statusMatches = (house: RegistryHouse, status: AllHousesStatus) =>
  status === "all" ||
  (status === "owned" && !!house.owner) ||
  (status === "rented" && house.tenants.length > 0) ||
  (status === "vacant" && house.owner?.occupancy === OCCUPANCY.VACANT) ||
  (status === "unassigned" && !house.owner && !house.tenants.length)

/**
 * Houses of every society (from each structure) with owner and tenants, filtered and paginated.
 * Ordered by society name, then block and floor as in the structure.
 */
export async function listAllHouses(
  societies: readonly (SocietyLike & { name: string })[],
  { q = "", status = "all", page = 1, limit = 20 }: { q?: string; status?: AllHousesStatus; page?: number; limit?: number }
) {
  const search = q.trim().toLowerCase()
  const rows: AllHousesRow[] = []
  for (const society of societies) {
    const { blocks, others } = await listSocietyHouses(society)
    const ref = { id: String(society._id), name: society.name }
    for (const house of [...blocks.flatMap((b) => b.floors.flatMap((f) => f.houses)), ...others]) {
      if (!statusMatches(house, status)) continue
      const haystack = [ref.name, house.label, house.owner?.fullName, house.owner?.email, ...house.tenants.flatMap((t) => [t.fullName, t.email])]
      if (search && !haystack.some((value) => value?.toLowerCase().includes(search))) continue
      rows.push({ ...house, society: ref })
    }
  }
  const total = rows.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const current = Math.min(Math.max(1, page), totalPages)
  return { data: rows.slice((current - 1) * limit, current * limit), page: current, limit, total, totalPages }
}

export type AllHousesPage = Awaited<ReturnType<typeof listAllHouses>>
