// One-off migration: converts societies.status to its string value.
// Handles the old numeric codes (1-4), "invite_failed" (now tracked per admin) and the older
// isActive + onboardingStatus fields. Safe to re-run.
// Run: node --env-file=.env scripts/migrate-society-status.mjs
import mongoose from "mongoose"

const url = process.env.MONGODB_URL
if (!url) throw new Error("MONGODB_URL is not set")

await mongoose.connect(url, { dbName: process.env.MONGODB_DB })
const societies = mongoose.connection.db.collection("societies")

const toString = {
  $switch: {
    branches: [
      { case: { $in: ["$status", [1, "1"]] }, then: "active" },
      { case: { $in: ["$status", [2, "2"]] }, then: "inactive" },
      { case: { $in: ["$status", [3, "3"]] }, then: "invited" },
      { case: { $in: ["$status", [4, "4", "invite_failed"]] }, then: "invited" },
      { case: { $eq: ["$isActive", false] }, then: "inactive" },
      { case: { $eq: ["$onboardingStatus", "invitation_sent"] }, then: "invited" },
      { case: { $eq: ["$onboardingStatus", "invitation_failed"] }, then: "invited" },
    ],
    default: "active",
  },
}
const needsMigration = {
  $or: [
    { status: { $nin: ["active", "inactive", "invited"] } },
    { isActive: { $exists: true } },
    { onboardingStatus: { $exists: true } },
  ],
}

const result = await societies.updateMany(needsMigration, [
  { $set: { status: toString } },
  { $unset: ["isActive", "onboardingStatus"] },
])
console.log(`Migrated ${result.modifiedCount} societies`)
const counts = await societies.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray()
console.log("Societies per status:", counts.map(({ _id, count }) => `${_id}: ${count}`).join(", "))

await mongoose.disconnect()
