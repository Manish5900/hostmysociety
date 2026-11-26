import { ApiError, json, parseBody, route } from "@/lib/api"
import { RESET_TOKEN_TTL_SECONDS, signToken } from "@/lib/auth/jwt"
import { OTP_MAX_ATTEMPTS, otpMatches } from "@/lib/auth/otp"
import { connectDB } from "@/lib/db"
import { verifyOtpSchema } from "@/lib/validations/auth"
import { User } from "@/models/user"

const INVALID = "Invalid or expired code"

export const POST = route(async (request) => {
  const { email, otp } = await parseBody(request, verifyOtpSchema)
  await connectDB()

  const normalizedEmail = email.toLowerCase()
  const user = await User.findOne({ email: normalizedEmail, isActive: true }).select("+passwordReset")
  const reset = user?.passwordReset

  if (!user || !reset?.otpHash || !reset.expiresAt || reset.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, INVALID)
  }
  if ((reset.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    throw new ApiError(429, "Too many attempts. Request a new code.")
  }

  if (!otpMatches(normalizedEmail, otp, reset.otpHash)) {
    reset.attempts = (reset.attempts ?? 0) + 1
    await user.save()
    throw new ApiError(400, INVALID)
  }

  // OTP is single-use.
  user.passwordReset = undefined
  await user.save()

  const resetToken = await signToken(
    { sub: user._id.toString(), purpose: "password-reset", tv: user.tokenVersion },
    RESET_TOKEN_TTL_SECONDS
  )
  return json({ resetToken })
})
