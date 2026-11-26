// One-off migration: renames societies.registrationNumber -> regNumber and swaps its unique index.
// Run: node --env-file=.env scripts/migrate-reg-number.mjs
import mongoose from "mongoose"

const url = process.env.MONGODB_URL
if (!url) throw new Error("MONGODB_URL is not set")

await mongoose.connect(url, { dbName: process.env.MONGODB_DB })
const societies = mongoose.connection.db.collection("societies")

const { modifiedCount } = await societies.updateMany(
  { registrationNumber: { $exists: true } },
  { $rename: { registrationNumber: "regNumber" } }
)
console.log(`Renamed field on ${modifiedCount} societies`)

const indexes = await societies.indexes()
if (indexes.some((index) => index.name === "registrationNumber_1")) {
  await societies.dropIndex("registrationNumber_1")
  console.log("Dropped index registrationNumber_1")
}
if (!indexes.some((index) => index.name === "regNumber_1")) {
  await societies.createIndex({ regNumber: 1 }, { unique: true, sparse: true })
  console.log("Created unique sparse index regNumber_1")
}

await mongoose.disconnect()
