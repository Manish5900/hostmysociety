import type { Metadata } from "next"
import { ForgotPasswordFlow } from "./forgot-password-flow"

export const metadata: Metadata = { title: "Forgot password — SocietyHub" }

export default function ForgotPasswordPage() {
  return <ForgotPasswordFlow />
}
