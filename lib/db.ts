import mongoose from "mongoose"
import { env } from "@/lib/env"

type MongooseCache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null }

// Reuse the connection across hot reloads and serverless invocations.
const globalForMongoose = globalThis as unknown as { mongooseCache?: MongooseCache }
const cache: MongooseCache = (globalForMongoose.mongooseCache ??= { conn: null, promise: null })

export async function connectDB() {
  if (cache.conn) return cache.conn

  cache.promise ??= mongoose.connect(env.mongodbUrl, {
    dbName: env.mongodbDb,
    bufferCommands: false,
  })

  try {
    cache.conn = await cache.promise
  } catch (error) {
    cache.promise = null
    throw error
  }
  return cache.conn
}
