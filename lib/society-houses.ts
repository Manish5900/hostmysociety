import { SocietyType } from "@/lib/constants/society"

type FloorInput = { floorNumber: number; totalHouses: number }
type BlockInput = { name: string; floors: FloorInput[]; totalHouses?: number }

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0)

/**
 * Takes the blocks array from the payload and returns it as stored, with `totalBlockHouses` added right after `name`:
 * - apartment: sum of houses on the block's floors
 * - row house: the block's own house count (floors are dropped)
 * plus `totalSocietyHouses` (sum of all blocks).
 */
export function calculateHouseTotals(type: SocietyType, blocks: BlockInput[]) {
  const withTotals = blocks.map(({ name: rawName, floors, totalHouses }) => {
    // A blank name (allowed for row houses) is not stored.
    const name = rawName.trim() || undefined
    return type === SocietyType.RowHouse
      ? { name, totalBlockHouses: totalHouses ?? 0, floors: [] }
      : { name, totalBlockHouses: sum(floors.map((floor) => floor.totalHouses)), floors }
  })

  return {
    blocks: withTotals,
    totalSocietyHouses: sum(withTotals.map((block) => block.totalBlockHouses)),
  }
}
