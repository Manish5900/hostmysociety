// One-off migration: moves users' single block / houseNumber / occupancy into the `houses` array
// (owners can now own several houses and tenants rent several). Safe to re-run.
// Run: node --env-file=.env scripts/migrate-user-houses.mjs
import mongoose from "mongoose"

const url = process.env.MONGODB_URL
if (!url) throw new Error("MONGODB_URL is not set")

await mongoose.connect(url, { dbName: process.env.MONGODB_DB })
const users = mongoose.connection.db.collection("users")

const legacy = { $or: [{ houseNumber: { $exists: true } }, { block: { $exists: true } }, { occupancy: { $exists: true } }] }

const withHouse = await users.updateMany({ ...legacy, houseNumber: { $nin: [null, ""] } }, [
  {
    $set: {
      houses: {
        $concatArrays: [
          { $ifNull: ["$houses", []] },
          [
            {
              $arrayToObject: {
                $filter: {
                  input: [
                    { k: "block", v: { $ifNull: ["$block", null] } },
                    { k: "houseNumber", v: "$houseNumber" },
                    { k: "occupancy", v: { $ifNull: ["$occupancy", null] } },
                  ],
                  cond: { $and: [{ $ne: ["$$this.v", null] }, { $ne: ["$$this.v", ""] }] },
                },
              },
            },
          ],
        ],
      },
    },
  },
  { $unset: ["block", "houseNumber", "occupancy"] },
])
// Leftover fields without a house number (nothing to keep).
const cleared = await users.updateMany(legacy, { $unset: { block: "", houseNumber: "", occupancy: "" } })
const missing = await users.updateMany({ houses: { $exists: false } }, { $set: { houses: [] } })

console.log(`Moved houses for ${withHouse.modifiedCount} users, cleared ${cleared.modifiedCount}, initialised ${missing.modifiedCount}`)
await mongoose.disconnect()
