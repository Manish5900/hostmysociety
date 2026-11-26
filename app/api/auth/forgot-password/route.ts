import { json, parseBody, route } from "@/lib/api"
import { OTP_RESEND_COOLDOWN_MS, OTP_TTL_MS, generateOtp, hashOtp } from "@/lib/auth/otp"
import { connectDB } from "@/lib/db"
import { sendOtpEmail } from "@/lib/mail"
import { forgotEmailSchema } from "@/lib/validations/auth"
import { User } from "@/models/user"

const GENERIC = { message: "If an account exists for this email, a verification code has been sent." }

export const POST = route(async (request) => {
  const { email } = await parseBody(request, forgotEmailSchema)
  await connectDB()

  const normalizedEmail = email.toLowerCase()
  const user = await User.findOne({ email: normalizedEmail, isActive: true }).select("+passwordReset")

  // Same response whether or not the account exists, to avoid leaking registered emails.
  if (!user) return json(GENERIC)

  const sentAt = user.passwordReset?.sentAt?.getTime() ?? 0
  if (Date.now() - sentAt < OTP_RESEND_COOLDOWN_MS) return json(GENERIC)

  const otp = generateOtp()
  user.passwordReset = {
    otpHash: hashOtp(normalizedEmail, otp),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
    attempts: 0,
    sentAt: new Date(),
  }
  await user.save()

  try {
    await sendOtpEmail(normalizedEmail, otp)
  } catch (error) {
    // Don't leave a code (and resend cooldown) behind that the user never received.
    user.passwordReset = undefined
    await user.save()
    throw error
  }

  return json(GENERIC)
})
