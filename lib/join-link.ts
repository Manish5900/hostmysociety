import { randomBytes } from "node:crypto"
import { ApiError } from "@/lib/api"
import { actorRole, type Actor } from "@/lib/auth/actor"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { isRequestReviewer } from "@/lib/constants/requests"
import { connectDB } from "@/lib/db"
import { Society } from "@/models/society"

/** Unguessable, URL-safe code for /join/<code>. */
const newCode = () => randomBytes(9).toString("base64url")

/** Super admin, admin and committee members (the people who approve the resulting requests). */
export function assertCanManageJoinLink(actor: Actor) {
  if (!isRequestReviewer(actorRole(actor))) throw new ApiError(403, "You can't manage the join link")
}

type SocietyWithLink = { _id: unknown; joinLink?: { code?: string | null; enabled?: boolean | null } | null }

export const toJoinLink = (society: SocietyWithLink) => ({
  code: society.joinLink?.code ?? null,
  enabled: !!society.joinLink?.enabled && !!society.joinLink?.code,
})

export type JoinLink = ReturnType<typeof toJoinLink>

/** Turns the link on or off; the first time it's turned on a code is created. */
export async function setJoinLinkEnabled(society: SocietyWithLink, enabled: boolean) {
  await connectDB()
  const code = society.joinLink?.code || newCode()
  const updated = await Society.findByIdAndUpdate(
    society._id,
    { $set: { joinLink: { code, enabled } } },
    { returnDocument: "after" }
  )
  return toJoinLink(updated!)
}

/** Replaces the code (and enables the link): the old link and printed QR codes stop working. */
export async function regenerateJoinLink(society: SocietyWithLink) {
  await connectDB()
  const updated = await Society.findByIdAndUpdate(
    society._id,
    { $set: { joinLink: { code: newCode(), enabled: true } } },
    { returnDocument: "after" }
  )
  return toJoinLink(updated!)
}

/** The society behind an enabled join link, or null when the code is unknown, turned off or the society is inactive. */
export async function findSocietyByJoinCode(code: string) {
  if (!/^[\w-]{6,32}$/.test(code)) return null
  await connectDB()
  const society = await Society.findOne({ "joinLink.code": code, "joinLink.enabled": true })
  if (!society || society.status === SOCIETY_STATUS.INACTIVE) return null
  return society
}
