import { json, parseBody, route } from "@/lib/api"
import { assertSocietyAccess, requireActor } from "@/lib/auth/actor"
import { assertCanManageJoinLink, regenerateJoinLink, setJoinLinkEnabled, toJoinLink } from "@/lib/join-link"
import { findSociety } from "@/lib/society"
import { updateJoinLinkSchema } from "@/lib/validations/join"

type Context = RouteContext<"/api/societies/[societyId]/join-link">

async function load(request: Request, ctx: Context) {
  const { societyId } = await ctx.params
  const actor = await requireActor(request)
  assertSocietyAccess(actor, societyId)
  assertCanManageJoinLink(actor)
  return findSociety(societyId)
}

/** The society's self-registration link: `{ data: { code, enabled } }` (super admin, admin, committee). */
export const GET = route(async (request, ctx: Context) => {
  const society = await load(request, ctx)
  return json({ data: toJoinLink(society) })
})

/** Turns the link on or off (`{ enabled }`). The code is created the first time it's turned on. */
export const PATCH = route(async (request, ctx: Context) => {
  const society = await load(request, ctx)
  const { enabled } = await parseBody(request, updateJoinLinkSchema)
  const data = await setJoinLinkEnabled(society, enabled)
  return json({ message: enabled ? "Join link turned on" : "Join link turned off", data })
})

/** Creates a new code; the old link and printed QR codes stop working. */
export const POST = route(async (request, ctx: Context) => {
  const society = await load(request, ctx)
  const data = await regenerateJoinLink(society)
  return json({ message: "New join link created. The old link and QR code no longer work.", data })
})
