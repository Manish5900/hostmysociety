import { createHmac, randomInt, timingSafeEqual } from "node:crypto"
import { env } from "@/lib/env"

export const OTP_TTL_MS = 10 * 60 * 1000
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000
export const OTP_MAX_ATTEMPTS = 5

export const generateOtp = () => randomInt(0, 1_000_000).toString().padStart(6, "0")

export const hashOtp = (email: string, otp: string) =>
  createHmac("sha256", env.authSecret).update(`${email}:${otp}`).digest("hex")

export function otpMatches(email: string, otp: string, storedHash: string) {
  const a = Buffer.from(hashOtp(email, otp), "hex")
  const b = Buffer.from(storedHash, "hex")
  return a.length === b.length && timingSafeEqual(a, b)
}
