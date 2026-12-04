// Read-only report: houses held by more than one owner / admin / committee member in the same society
// (made before the "one owner per house" check existed). "01" and "1" count as the same house.
// Run: node --env-file=.env scripts/report-house-conflicts.mjs
import mongoose from "mongoose"

const url = process.env.MONGODB_URL
if (!url) throw new Error("MONGODB_URL is not set")

await mongoose.connect(url, { dbName: process.env.MONGODB_DB })
const db = mongoose.connection.db

const normalize = (block, houseNumber) =>
  `${(block ?? "").trim().toUpperCase()}|${String(houseNumber ?? "").trim().toUpperCase().replace(/\d+/g, (d) => String(Number(d)))}`

const holders = await db
  .collection("users")
  .find(
    { isActive: { $ne: false }, role: { $in: ["owner", "admin", "committee_member"] }, "houses.0": { $exists: true } },
    { projection: { firstName: 1, lastName: 1, email: 1, role: 1, society: 1, houses: 1 } }
  )
  .toArray()

const byHouse = new Map()
for (const user of holders) {
  for (const house of user.houses) {
    const key = `${user.society}::${normalize(house.block, house.houseNumber)}`
    if (!byHouse.has(key)) byHouse.set(key, [])
    byHouse.get(key).push({ user, house })
  }
}

const societies = new Map(
  (await db.collection("societies").find({}, { projection: { name: 1 } }).toArray()).map((s) => [String(s._id), s.name])
)

let conflicts = 0
for (const [key, entries] of byHouse) {
  if (entries.length < 2) continue
  conflicts++
  const [societyId] = key.split("::")
  const { house } = entries[0]
  console.log(`\n${societies.get(societyId) ?? societyId} · ${[house.block, house.houseNumber].filter(Boolean).join("-")}`)
  for (const { user, house: h } of entries) {
    console.log(`  - ${user.firstName} ${user.lastName} <${user.email}> (${user.role}) as ${[h.block, h.houseNumber].filter(Boolean).join("-")}`)
  }
}
console.log(conflicts ? `\n${conflicts} house(s) with more than one holder.` : "No conflicts found.")
await mongoose.disconnect()
