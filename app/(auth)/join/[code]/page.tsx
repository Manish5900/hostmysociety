import type { Metadata } from "next"
import Link from "next/link"
import { AuthShell } from "@/components/auth/auth-shell"
import { buttonVariants } from "@/components/ui/button"
import { findSocietyByJoinCode } from "@/lib/join-link"
import { JoinCard } from "./join-card"

export const metadata: Metadata = { title: "Join your society — SocietyHub" }

export default async function JoinSocietyPage({ params }: PageProps<"/join/[code]">) {
  const { code } = await params
  const society = await findSocietyByJoinCode(code)

  if (!society) {
    return (
      <AuthShell
        title="Link not active"
        description="This join link is invalid or has been turned off. Ask your society office for the current link or QR code."
      >
        <Link href="/" className={buttonVariants({ variant: "outline", className: "w-full" })}>
          Go to home
        </Link>
      </AuthShell>
    )
  }

  const blocks = society.blocks.map((block) => block.name).filter((name): name is string => !!name)

  return <JoinCard code={code} societyName={society.name} blocks={blocks} />
}
