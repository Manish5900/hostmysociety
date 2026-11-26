import type { Metadata } from "next"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { AuthShell } from "@/components/auth/auth-shell"
import { SignInForm } from "./sign-in-form"

export const metadata: Metadata = { title: "Sign in — SocietyHub" }

export default function SignInPage() {
  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to manage your society."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href="/signup" className={buttonVariants({ variant: "link", size: "sm" })}>
            Sign up
          </Link>
        </>
      }
    >
      <SignInForm />
    </AuthShell>
  )
}
