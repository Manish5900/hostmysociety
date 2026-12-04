import { SocietyType } from "@/lib/constants/society"

/** One house of the society, generated from its blocks / floors. */
export type StructureHouse = {
  /** Block name ("" for societies without named blocks). */
  block: string
  /** As shown and stored: "01" (ground floor / row house), "101", "1001". */
  houseNumber: string
  /** Floor number (0 = ground); null for row houses / bungalows. */
  floor: number | null
}

export type StructureFloor = { floor: number | null; houses: StructureHouse[] }
export type StructureBlock = { block: string; floors: StructureFloor[] }

type BlockInput = {
  name?: string | null
  totalBlockHouses: number
  floors: readonly { floorNumber: number; totalHouses: number }[]
}

const pad2 = (n: number) => String(n).padStart(2, "0")

/**
 * House numbers on a floor: ground floor "01", "02", …; floor N "N01", "N02", … (floor 10 → "1001").
 * Row houses / bungalows (no floors): "01", "02", … per block.
 */
export const houseNumberFor = (floor: number | null, index: number) =>
  floor === null || floor === 0 ? pad2(index) : `${floor}${pad2(index)}`

/** Every house the society's structure defines, grouped by block and floor (floors bottom-up). */
export function generateSocietyHouses(type: string, blocks: readonly BlockInput[]): StructureBlock[] {
  return blocks.map((input) => {
    const block = input.name?.trim() ?? ""
    const make = (floor: number | null, count: number) =>
      Array.from({ length: Math.max(0, count) }, (_, i) => ({ block, houseNumber: houseNumberFor(floor, i + 1), floor }))

    if (type === SocietyType.RowHouse || !input.floors.length) {
      return { block, floors: [{ floor: null, houses: make(null, input.totalBlockHouses) }] }
    }
    const floors = [...input.floors]
      .sort((a, b) => a.floorNumber - b.floorNumber)
      .map(({ floorNumber, totalHouses }) => ({ floor: floorNumber, houses: make(floorNumber, totalHouses) }))
    return { block, floors }
  })
}

/** "Ground floor", "Floor 3", or "" for row houses. */
export const floorLabel = (floor: number | null) => (floor === null ? "" : floor === 0 ? "Ground floor" : `Floor ${floor}`)
