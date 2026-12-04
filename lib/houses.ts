import type { Occupancy } from "@/lib/constants/requests"

/** A house in the society. `block` is empty/null for societies without named blocks. */
export type HouseRef = { block?: string | null; houseNumber: string }

/** One of a member's houses. Owners also track who lives in it. */
export type MemberHouse = {
  block: string | null
  houseNumber: string
  occupancy: Occupancy | null
  /** Tenants: the day they rent this house from (ISO). */
  rentedFrom: string | null
}

/** Anything with house fields (a member's house, a request); missing parts never match. */
type HouseLike = { block?: string | null; houseNumber?: string | null }

/**
 * Canonical form for comparing house numbers: case-insensitive and ignoring leading zeros in each number,
 * so "01", "1" and "001" are the same house, as are "a-07" and "A-7".
 */
export const normalizeHouseNumber = (value: string) =>
  value.trim().toUpperCase().replace(/\d+/g, (digits) => String(Number(digits)))

const normalizeBlock = (value?: string | null) => (value ?? "").trim().toUpperCase()

export const sameHouse = (a: HouseLike | null | undefined, b: HouseLike | null | undefined) =>
  !!a?.houseNumber &&
  !!b?.houseNumber &&
  normalizeHouseNumber(a.houseNumber) === normalizeHouseNumber(b.houseNumber) &&
  normalizeBlock(a.block) === normalizeBlock(b.block)

/** The member's house matching `house`, if they have it. */
export const findHouse = <H extends HouseLike>(houses: readonly H[] | null | undefined, house: HouseLike) =>
  (houses ?? []).find((item) => sameHouse(item, house))

/** Stable key for lists and selects: "A|204". */
export const houseKey = (house: HouseLike) => `${house.block || ""}|${house.houseNumber ?? ""}`

export const parseHouseKey = (key: string): HouseRef => {
  const [block = "", houseNumber = ""] = key.split("|")
  return { block, houseNumber }
}

/**
 * Mongo filter for users who have this house (block stored unset when empty, which `null` matches).
 * Use as `User.find({ ...houseFilter(house) })`.
 */
export const houseFilter = (house: HouseRef) => ({
  houses: { $elemMatch: { houseNumber: house.houseNumber, block: house.block || null } },
})

/** Users who have any of these houses. */
export const anyHouseFilter = (houses: readonly HouseRef[]) => ({
  houses: { $elemMatch: { $or: houses.map((house) => ({ houseNumber: house.houseNumber, block: house.block || null })) } },
})

type RequestHouses = { block?: string | null; houseNumber?: string | null; houses?: readonly HouseLike[] | null }

/** Every house in a request: its `houses` list when it carries several, else its one house (if any). */
export const requestHouses = (request: RequestHouses): HouseRef[] =>
  request.houses?.length
    ? request.houses.filter((house) => house.houseNumber).map((house) => ({ block: house.block || "", houseNumber: house.houseNumber! }))
    : request.houseNumber
      ? [{ block: request.block || "", houseNumber: request.houseNumber }]
      : []

/** The first house plus `moreHouses` from an invite / join / add-house payload. */
export const payloadHouses = (values: { block?: string | null; houseNumber?: string | null; moreHouses?: readonly HouseRef[] }) =>
  requestHouses({ houses: [{ block: values.block, houseNumber: values.houseNumber }, ...(values.moreHouses ?? [])] })

/** Written exactly the same (unlike `sameHouse`, "02" and "2" differ): to tell a re-typed house from no change. */
export const exactSameHouse = (a: HouseLike | null | undefined, b: HouseLike | null | undefined) =>
  !!a?.houseNumber &&
  (a.houseNumber ?? "").trim() === (b?.houseNumber ?? "").trim() &&
  (a.block ?? "").trim() === (b?.block ?? "").trim()

/** Same canonical key for "A-01", "a-1" and "A-001": for matching houses across members, requests and the structure. */
export const canonicalHouseKey = (house: HouseLike) =>
  `${normalizeBlock(house.block)}|${normalizeHouseNumber(house.houseNumber ?? "")}`
