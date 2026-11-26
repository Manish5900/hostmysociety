import type { Metadata } from "next"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { AuthShell } from "@/components/auth/auth-shell"
import { SignUpForm } from "./sign-up-form"

export const metadata: Metadata = { title: "Sign up — SocietyHub" }

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create your account"
      description="Get your society up and running in minutes."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/signin" className={buttonVariants({ variant: "link", size: "sm" })}>
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthShell>
  )
}
