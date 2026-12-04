import type { QueryFilter } from "mongoose"
import { ApiError } from "@/lib/api"
import { actorRole, type Actor } from "@/lib/auth/actor"
import {
  actsDirectly,
  addRequestType,
  canRaiseRequest,
  canRequestHouse,
  CHANGE_REQUEST_TYPES,
  OCCUPANCY,
  OCCUPANCY_LABELS,
  formatHouse,
  HOUSE_REQUEST_TYPES,
  isRequestReviewer,
  REMOVE_REQUEST_TYPES,
  REQUEST_LOG_ACTION,
  REQUEST_STATUS,
  REQUEST_TYPE,
  REQUEST_TYPE_LABELS,
  type RequestLogAction,
  type Occupancy,
  type RequestStatus,
  type RequestType,
} from "@/lib/constants/requests"
import { canHaveHouses, isHouseRole, UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { formatDate, todayIso } from "@/lib/format"
import { anyHouseFilter, exactSameHouse, findHouse, houseKey, payloadHouses, requestHouses, sameHouse, type HouseRef } from "@/lib/houses"
import {
  addHouses,
  assertEmailFree,
  assertHouseFree,
  assertHousesAvailable,
  assertSocietyActive,
  deactivateMember,
  findAccountForHouse,
  houseTakenMessage,
  isHouseHolder,
  placeMember,
  removeHouse,
  type SocietyRef,
} from "@/lib/member-account"
import { isObjectId } from "@/lib/society"
import { onboardSocietyAdmin } from "@/lib/society-admin"
import type {
  EditRequestValues,
  HouseDetailsValues,
  ListRequestsQuery,
  PersonValues,
  RaiseRequestValues,
  ReviewRequestValues,
} from "@/lib/validations/request"
import { Request, type RequestDoc, type RequestDocument } from "@/models/request"
import { Society } from "@/models/society"
import { toMemberHouses, User, type UserDocument } from "@/models/user"

const OPEN_MEMBER_CHANGE_TYPES = [...REMOVE_REQUEST_TYPES, ...CHANGE_REQUEST_TYPES]

const fullName = (user: { firstName: string; lastName: string }) => `${user.firstName} ${user.lastName}`.trim()

/** One history log entry for the caller (the super admin key has no account: logged as "Super Admin"). */
function logEntry(actor: Actor, action: RequestLogAction, reason?: string) {
  return {
    action,
    by: actor.user?._id,
    name: actor.user ? actor.user.fullName : "Super Admin",
    role: actor.user?.role ?? UserRole.SuperAdmin,
    at: new Date(),
    reason: reason || undefined,
  }
}

const REVIEW_ACTIONS: string[] = [REQUEST_LOG_ACTION.APPROVED, REQUEST_LOG_ACTION.REJECTED]

/** Fields every view of a request needs (the requester's own view in Settings uses only these). */
function toRequestItem(request: RequestDocument) {
  const history = (request.history ?? []).map((entry) => ({
    action: entry.action as RequestLogAction,
    by: entry.by ? String(entry.by) : null,
    name: entry.name,
    role: entry.role as UserRole,
    at: entry.at.toISOString(),
    reason: entry.reason ?? null,
  }))
  const review = history.findLast((entry) => REVIEW_ACTIONS.includes(entry.action))
  return {
    id: request._id.toString(),
    type: request.type as RequestType,
    status: request.status as RequestStatus,
    block: request.block ?? null,
    houseNumber: request.houseNumber ?? null,
    /** Every house in the request (the first is `block`/`houseNumber`). */
    houses: requestHouses(request).map((house) => ({ block: house.block || null, houseNumber: house.houseNumber })),
    /** House change: the member's house being replaced (unset on requests from before members had several houses). */
    fromBlock: request.fromBlock ?? null,
    fromHouseNumber: request.fromHouseNumber ?? null,
    role: (request.role as UserRole | undefined) ?? null,
    person: request.person?.email
      ? { firstName: request.person.firstName!, lastName: request.person.lastName!, email: request.person.email }
      : null,
    occupancy: (request.occupancy as Occupancy | undefined) ?? null,
    previousOccupancy: (request.previousOccupancy as Occupancy | undefined) ?? null,
    note: request.note ?? null,
    /** Change owner: the day ownership was legally transferred. */
    transferDate: request.transferDate?.toISOString() ?? null,
    /** Occupancy change to Rented: the day the house is rented from. */
    rentedFrom: request.rentedFrom?.toISOString() ?? null,
    /** Raised by the new resident through the society's join link / QR code. */
    selfRegistered: !!request.selfRegistered,
    rejectionReason: request.rejectionReason ?? null,
    createdAt: (request.get("createdAt") as Date).toISOString(),
    reviewedAt: request.reviewedAt?.toISOString() ?? null,
    /** Who approved or rejected it, and when (from the history log). */
    reviewedBy: review ? { name: review.name, role: review.role, at: review.at } : null,
    /** Oldest first. */
    history,
  }
}

export type RequestItem = ReturnType<typeof toRequestItem>

// ---------------------------------------------------------------- house details (Settings)

/** Named blocks of the society; empty when its blocks have no names (row houses). */
export async function getSocietyBlocks(societyId: unknown) {
  if (!societyId) return []
  await connectDB()
  const society = await Society.findById(societyId).select("blocks")
  return (society?.blocks ?? []).map((block) => block.name).filter((name): name is string => !!name)
}

/** Mongo filter for a request's (or another document's) house fields; a blank block matches unset. */
const houseFields = (house: HouseRef, prefix: "" | "from" = "") =>
  prefix
    ? { fromHouseNumber: house.houseNumber, fromBlock: house.block || null }
    : { houseNumber: house.houseNumber, block: house.block || null }

/** Throws while a Change owner request for this owner's house is waiting: the house is locked until it's decided. */
async function assertNoPendingSale(ownerId: UserDocument["_id"], house: HouseRef) {
  const pending = await Request.exists({
    user: ownerId,
    type: REQUEST_TYPE.CHANGE_OWNER,
    status: REQUEST_STATUS.PENDING,
    ...houseFields(house),
  })
  if (pending) {
    throw new ApiError(409, `A change of owner for ${formatHouse(house.block, house.houseNumber)} is waiting for approval`)
  }
}

/** Pending requests that would give a house to a holder (owner, admin, committee member). */
const HOLDER_REQUEST_TYPES = [
  REQUEST_TYPE.ADD_OWNER,
  REQUEST_TYPE.ADD_ADMIN,
  REQUEST_TYPE.ADD_COMMITTEE_MEMBER,
  REQUEST_TYPE.CHANGE_OWNER,
  REQUEST_TYPE.HOUSE_ADD,
  REQUEST_TYPE.HOUSE_CHANGE,
]

/**
 * Throws if `role` holds houses and another pending request would already give one of these houses to a
 * different holder (one owner per house). `exceptUser`: the member's own house requests don't count.
 */
async function assertNoPendingHolder(
  societyId: unknown,
  role: string,
  houses: readonly HouseRef[],
  { exceptUser, exceptRequestId, reveal = false }: { exceptUser?: unknown; exceptRequestId?: unknown; reveal?: boolean } = {}
) {
  if (!isHouseHolder(role) || !houses.length) return
  await connectDB()
  const pending = await Request.find({
    society: String(societyId),
    status: REQUEST_STATUS.PENDING,
    type: { $in: HOLDER_REQUEST_TYPES },
  }).select("type role user block houseNumber houses person")
  const givesToHolder = (request: RequestDocument) => {
    if (exceptRequestId && String(request._id) === String(exceptRequestId)) return false
    if (request.type === REQUEST_TYPE.HOUSE_ADD || request.type === REQUEST_TYPE.HOUSE_CHANGE) {
      // Their own house requests; older ones don't record the role.
      if (exceptUser && String(request.user) === String(exceptUser)) return false
      return !!request.role && isHouseHolder(request.role)
    }
    return true
  }
  houses.forEach((house, index) => {
    const clash = pending.find((request) => givesToHolder(request) && requestHouses(request).some((item) => sameHouse(item, house)))
    if (!clash) return
    const label = formatHouse(house.block, house.houseNumber)
    const who = clash.person?.firstName ? ` to ${fullName(clash.person as { firstName: string; lastName: string })}` : ""
    throw new ApiError(
      409,
      reveal
        ? `A request giving ${label}${who} is already waiting for approval. A house can have only one owner.`
        : houseTakenMessage(label),
      { [housePath(index)]: [reveal ? "Already requested for another member" : "Already registered"] }
    )
  })
}

/**
 * A House change that only writes the same house differently ("02" → "2", "a" → "A"): allowed, unlike
 * changing to another of the member's houses. `existing` is their house matching the new one.
 */
const isRetype = (existing: HouseRef | null | undefined, next: HouseRef, from?: HouseRef | null) =>
  !!existing && !!from && sameHouse(existing, from) && !exactSameHouse(existing, next)

/** Requests about this house, whether it's their only house or one of several (`houses`). */
const anyRequestHouse = (house: HouseRef) => ({
  $or: [houseFields(house), { houses: { $elemMatch: houseFields(house) } }],
})

/** House fields for a new request: the first house, plus the full list when there are several. */
const requestHouseFields = (houses: readonly HouseRef[]) => ({
  block: houses[0]?.block || undefined,
  houseNumber: houses[0]?.houseNumber,
  houses: houses.length > 1 ? houses.map((house) => ({ block: house.block || undefined, houseNumber: house.houseNumber })) : undefined,
})

/**
 * House details for the signed-in user's profile: their verified houses (owners: with occupancy and its
 * latest open/rejected request) and their open or rejected house requests.
 */
export async function getMyHouses(user: UserDocument) {
  await connectDB()
  const notApproved = { user: user._id, status: { $ne: REQUEST_STATUS.APPROVED } }
  const isOwner = user.role === UserRole.Owner
  // Owners, admins and committee members set who lives in their houses (and see their tenants).
  const holdsHouses = isHouseHolder(user.role)
  const ownHouses = user.houses.map((house) => ({ block: house.block ?? "", houseNumber: house.houseNumber }))
  const tenants =
    holdsHouses && ownHouses.length
      ? await User.find({ society: user.society, role: UserRole.Tenant, isActive: true, ...anyHouseFilter(ownHouses) })
          .select("firstName lastName email houses lastLoginAt")
          .sort({ firstName: 1 })
      : []
  const [houseRequests, occupancyRequests, changeOwnerRequests] = await Promise.all([
    Request.find({ ...notApproved, type: { $in: HOUSE_REQUEST_TYPES } }).sort({ createdAt: -1 }).limit(20),
    holdsHouses ? Request.find({ ...notApproved, type: REQUEST_TYPE.OCCUPANCY_CHANGE }).sort({ createdAt: -1 }).limit(50) : [],
    // Handing a house to a new owner (raised by them, or by the admin / committee about them).
    isOwner ? Request.find({ ...notApproved, type: REQUEST_TYPE.CHANGE_OWNER }).sort({ createdAt: -1 }).limit(50) : [],
  ])
  // Pending ones, and a rejection until a newer request is sent for the same house.
  const seen = new Set<string>()
  const requests = houseRequests.filter((request) => {
    const key = houseKey(request.fromHouseNumber ? { block: request.fromBlock, houseNumber: request.fromHouseNumber } : request)
    if (request.status === REQUEST_STATUS.PENDING) return seen.add(key)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  return {
    houses: toMemberHouses(user.houses).map((house) => {
      const latest = occupancyRequests.find((request) => sameHouse(request, house))
      const sale = changeOwnerRequests.find((request) => sameHouse(request, house))
      return {
        ...house,
        /** Tenants living in this house, with the day each rents it from. */
        tenants: tenants
          .map((tenant) => ({ tenant, rented: findHouse(tenant.houses, house) }))
          .filter(({ rented }) => !!rented)
          .map(({ tenant, rented }) => ({
            id: tenant._id.toString(),
            fullName: tenant.fullName,
            email: tenant.email,
            rentedFrom: rented!.rentedFrom?.toISOString() ?? null,
            /** Hasn't signed in yet (invitation pending). */
            invited: !tenant.lastLoginAt,
          })),
        occupancyRequest: latest ? toRequestItem(latest) : null,
        /** Latest open or rejected Change owner request for this house (pending: actions are locked). */
        changeOwnerRequest: sale ? toRequestItem(sale) : null,
      }
    }),
    requests: requests.map(toRequestItem),
    /** Owners: houses sold through a Change owner request (read-only), newest first. */
    soldHouses: [...user.soldHouses]
      .sort((a, b) => b.soldAt.getTime() - a.soldAt.getTime())
      .map((sold) => ({
        block: sold.block || null,
        houseNumber: sold.houseNumber,
        soldAt: sold.soldAt.toISOString(),
        soldTo: sold.soldTo || null,
        transferredOn: sold.transferredOn?.toISOString() ?? null,
      })),
    blocks: await getSocietyBlocks(user.society),
  }
}

/** Field-error path of the n-th house in a payload: the first house, then `moreHouses.<i>`. */
const housePath = (index: number, field: "block" | "houseNumber" = "houseNumber") =>
  index === 0 ? field : `moreHouses.${index - 1}.${field}`

/** Checks each house's block against the society's named blocks (when it has any). */
async function assertValidBlocks(societyId: unknown, houses: readonly HouseRef[]) {
  const blocks = await getSocietyBlocks(societyId)
  if (!blocks.length) return
  houses.forEach(({ block }, index) => {
    if (!blocks.includes(block ?? "")) {
      throw new ApiError(400, "Validation failed", { [housePath(index, "block")]: [block ? "Unknown block/wing" : "Select a block/wing"] })
    }
  })
}

/**
 * Asks for houses to be added to the signed-in user (one House add request for the first house plus
 * `moreHouses`), or with `from` for one of their verified houses to be changed (House change).
 * Super admin / admin requests apply straight away.
 */
export async function submitHouseRequest(user: UserDocument, values: HouseDetailsValues) {
  const { from } = values
  if (!canRequestHouse(user.role)) throw new ApiError(403, "Your account has no house")
  if (!user.society) throw new ApiError(409, "You aren't linked to a society yet")
  const houses = payloadHouses(values)
  await assertValidBlocks(user.society, houses)
  if (from && !findHouse(user.houses, from)) throw new ApiError(404, "That house isn't one of your verified houses")
  houses.forEach((house, index) => {
    const existing = findHouse(user.houses, house)
    if (!existing || isRetype(existing, house, from)) return
    throw new ApiError(409, `${formatHouse(house.block, house.houseNumber)} is already one of your verified houses`, {
      [housePath(index)]: ["Already verified"],
    })
  })
  if (from) await assertNoPendingSale(user._id, from)

  const type = from ? REQUEST_TYPE.HOUSE_CHANGE : REQUEST_TYPE.HOUSE_ADD
  assertCanRaise(user.role as UserRole, type)
  // One owner per house: owners, admins and committee members can't take a house someone else holds.
  // Only admins and committee members (who see all members anyway) are told who has the house.
  const reveal = isRequestReviewer(user.role)
  await assertHousesAvailable(user.society, user.role, houses, [user._id], { reveal })
  await assertNoPendingHolder(user.society, user.role, houses, { exceptUser: user._id, reveal })

  await connectDB()
  const pending = { user: user._id, type: { $in: HOUSE_REQUEST_TYPES }, status: REQUEST_STATUS.PENDING }
  for (const [index, house] of houses.entries()) {
    if (await Request.exists({ ...pending, ...anyRequestHouse(house) })) {
      throw new ApiError(409, `A request for ${formatHouse(house.block, house.houseNumber)} is already waiting for approval`, {
        [housePath(index)]: ["Already requested"],
      })
    }
  }
  if (from && (await Request.exists({ ...pending, ...houseFields(from, "from") }))) {
    throw new ApiError(409, `A change of ${formatHouse(from.block, from.houseNumber)} is already waiting for approval`)
  }

  const request = await Request.create({
    type,
    society: user.society,
    requestedBy: user._id,
    user: user._id,
    // Recorded so a pending house request counts towards "one owner per house".
    role: user.role,
    ...requestHouseFields(houses),
    fromBlock: from?.block || undefined,
    fromHouseNumber: from?.houseNumber,
    history: [logEntry({ kind: "user", user }, REQUEST_LOG_ACTION.CREATED)],
  })
  // Admins' own house details apply straight away, logged as approved by themselves.
  if (actsDirectly(user.role)) {
    const society = await Society.findById(user.society)
    await applyDirect(request, { kind: "user", user }, society!)
    return { item: toRequestItem(request), applied: true }
  }
  return { item: toRequestItem(request), applied: false }
}

// ---------------------------------------------------------------- adding members

/** Throws if a pending request already invites this email (to any of these houses, when given). */
async function assertNoPendingInvite(email: string, houses: readonly HouseRef[] = [], exceptRequestId?: unknown) {
  const base = {
    status: REQUEST_STATUS.PENDING,
    "person.email": email.toLowerCase(),
    // When editing a request, it doesn't clash with itself.
    ...(exceptRequestId ? { _id: { $ne: exceptRequestId } } : {}),
  }
  if (!houses.length) {
    if (await Request.exists(base)) {
      throw new ApiError(409, `A request to add ${email} is already waiting for approval`, { email: ["Already requested"] })
    }
    return
  }
  for (const house of houses) {
    if (await Request.exists({ ...base, ...anyRequestHouse(house) })) {
      throw new ApiError(409, `A request to add ${email} to ${formatHouse(house.block, house.houseNumber)} is already waiting for approval`, {
        email: ["Already requested"],
      })
    }
  }
}

/**
 * Checks the person can be given the house: nobody has the email, or it's an owner/tenant of this society
 * with the same role who doesn't have the house yet (the house is then added to their account).
 */
async function assertCanPlace(society: SocietyRef, email: string, role: UserRole, houses: readonly HouseRef[]) {
  if (!isHouseRole(role)) return assertEmailFree(email)
  const existing = await findAccountForHouse(society, email, role)
  if (existing) houses.forEach((house) => assertHouseFree(existing, house))
}

/** Id of the account with this email, if any (a promoted / existing member keeps their own houses). */
async function accountIdByEmail(email: string) {
  await connectDB()
  return (await User.findOne({ email: email.toLowerCase() }).select("_id"))?._id
}

/**
 * Records an Add … request. For committee members and owners it's applied only once approved; super admin
 * and admin adds are applied straight away and logged. An owner or tenant who already has an account in the
 * society gets the house added to it; anyone else gets a new account and an invitation email.
 */
export async function createAddRequest(
  actor: Actor,
  society: SocietyRef,
  values: PersonValues & { role: UserRole; block?: string; houseNumber?: string; moreHouses?: HouseRef[] }
) {
  const type = addRequestType(values.role)
  if (!type) throw new ApiError(403, `A ${values.role} can't be added through a request`, { role: ["Not allowed"] })
  assertCanRaise(actorRole(actor), type)
  assertSocietyActive(society)
  // Several houses of one person go in this one request: one approval, one invitation email.
  const houses = canHaveHouses(values.role) ? payloadHouses(values) : []
  if (houses.length) await assertValidBlocks(society._id, houses)
  // Admin onboarding does its own checks (it may promote a member of the same society).
  if (type !== REQUEST_TYPE.ADD_ADMIN) await assertCanPlace(society, values.email, values.role, houses)
  await assertNoPendingInvite(values.email, houses)
  const reveal = isRequestReviewer(actorRole(actor))
  await assertHousesAvailable(String(society._id), values.role, houses, [await accountIdByEmail(values.email)], { reveal })
  await assertNoPendingHolder(society._id, values.role, houses, { reveal })
  const request = await Request.create({
    type,
    society: String(society._id),
    requestedBy: actor.user?._id,
    role: values.role,
    ...requestHouseFields(houses),
    person: { firstName: values.firstName, lastName: values.lastName, email: values.email },
    history: [logEntry(actor, REQUEST_LOG_ACTION.CREATED)],
  })
  if (!actsDirectly(actorRole(actor))) return { request, member: undefined, emailSent: undefined }
  const { member, emailSent } = await applyDirect(request, actor, society)
  return { request, member, emailSent }
}

/**
 * Self-registration through the society's join link / QR code: records a pending Add owner / Add tenant
 * request for the admin or committee to approve. On approval the house is added to the person's existing
 * owner/tenant account in the society, or a new account is created and emailed.
 */
export async function createSelfJoinRequest(
  society: SocietyRef,
  values: PersonValues & { role: UserRole.Owner | UserRole.Tenant; block: string; houseNumber: string; moreHouses?: HouseRef[] }
) {
  const type = addRequestType(values.role)!
  assertSocietyActive(society)
  // All their houses go in one request: one approval, one email.
  const houses = payloadHouses(values)
  await assertValidBlocks(society._id, houses)
  await assertCanPlace(society, values.email, values.role, houses)
  await assertNoPendingInvite(values.email, houses)
  await assertHousesAvailable(String(society._id), values.role, houses)
  await assertNoPendingHolder(society._id, values.role, houses)
  const name = fullName(values)
  return Request.create({
    type,
    society: String(society._id),
    selfRegistered: true,
    role: values.role,
    ...requestHouseFields(houses),
    person: { firstName: values.firstName, lastName: values.lastName, email: values.email },
    history: [{ action: REQUEST_LOG_ACTION.CREATED, name, role: values.role, at: new Date(), reason: "Self-registered via join link" }],
  })
}

// ---------------------------------------------------------------- remove / change / occupancy

/** Owner/tenant the request type is about (occupancy is always an owner's). */
const targetRole = (type: string) =>
  type === REQUEST_TYPE.REMOVE_TENANT || type === REQUEST_TYPE.CHANGE_TENANT ? UserRole.Tenant : UserRole.Owner

/** Throws unless the role may raise this request type (see REQUEST_TYPES_BY_ROLE). */
function assertCanRaise(role: UserRole, type: RequestType) {
  if (!canRaiseRequest(role, type)) {
    throw new ApiError(403, `You can't raise “${REQUEST_TYPE_LABELS[type]}” requests`)
  }
}

/**
 * Which of the member's houses a request is about: the one named, or their only house.
 * Null when they have none (a removal then deactivates the account; a change hands over no house).
 */
function pickHouse(target: UserDocument, house: HouseRef | undefined) {
  if (house) {
    const found = findHouse(target.houses, house)
    if (!found) throw new ApiError(404, `${target.fullName} isn't linked to ${formatHouse(house.block, house.houseNumber)}`)
    return found
  }
  if (target.houses.length > 1) throw new ApiError(400, "Validation failed", { house: ["Select a house"] })
  return target.houses[0] ?? null
}

/**
 * Raises a Remove/Change owner or tenant request, or an Occupancy change, for one of the member's houses
 * (see REQUEST_TYPES_BY_ROLE). Super admin and admin requests are applied (approved) straight away; others
 * wait for a reviewer. Owners only act on their own houses: their tenants, handing a house to a new owner,
 * and its occupancy.
 */
export async function raiseRequest(actor: Actor, society: SocietyRef, values: RaiseRequestValues) {
  const role = actorRole(actor)
  const societyId = String(society._id)
  assertCanRaise(role, values.type)
  await connectDB()

  // Owners may leave out `memberId` for their own house's occupancy; committee/admin always name the owner.
  // Owners may leave out `memberId` for their own houses; admins and committee members too for their own occupancy.
  const ownOccupancy = values.type === REQUEST_TYPE.OCCUPANCY_CHANGE && isHouseHolder(role)
  const targetId =
    values.memberId ?? (role === UserRole.Owner || ownOccupancy ? actor.user?._id.toString() : undefined)
  if (!targetId) throw new ApiError(400, "Validation failed", { memberId: ["Select a member"] })
  const target = await User.findOne({ _id: targetId, society: societyId, isActive: true })
  if (!target) throw new ApiError(404, "Member not found")
  const expected = targetRole(values.type)
  // Occupancy belongs to whoever holds the house: an owner, or an admin / committee member living in it.
  // Occupancy and changing the owner apply to whoever holds the house: an owner, or an admin / committee
  // member living in it. Tenant changes and removals keep to the exact role.
  const holderType = values.type === REQUEST_TYPE.OCCUPANCY_CHANGE || values.type === REQUEST_TYPE.CHANGE_OWNER
  const roleMatches = holderType ? isHouseHolder(target.role) : target.role === expected
  if (!roleMatches) {
    throw new ApiError(400, `${target.fullName} isn't ${expected === UserRole.Owner ? "an owner" : "a tenant"}`)
  }
  const house = pickHouse(target, values.house)

  if (role === UserRole.Owner) {
    const owner = actor.user!
    const ownHouse = !!house && !!findHouse(owner.houses, house)
    const allowed =
      expected === UserRole.Tenant ? ownHouse || String(target.invitedBy) === owner._id.toString() : ownHouse
    if (!allowed) throw new ApiError(403, "You can only make requests for your own houses")
  }

  if (values.type === REQUEST_TYPE.OCCUPANCY_CHANGE) {
    if (!house) throw new ApiError(409, `${target.fullName}'s house needs to be verified first`)
    return raiseOccupancyChange(actor, society, target, house, values)
  }

  assertSocietyActive(society)
  const open = { user: target._id, type: { $in: OPEN_MEMBER_CHANGE_TYPES }, status: REQUEST_STATUS.PENDING }
  if (await Request.exists({ ...open, ...(house ? houseFields(house) : {}) })) {
    const where = house ? ` and ${formatHouse(house.block, house.houseNumber)}` : ""
    throw new ApiError(409, `A request about ${target.fullName}${where} is already waiting for approval`)
  }
  // Change owner: when ownership was legally transferred (a day that has already come).
  let transferDate: Date | undefined
  if (values.type === REQUEST_TYPE.CHANGE_OWNER) {
    if (!values.transferDate) {
      throw new ApiError(400, "Validation failed", { transferDate: ["Pick the date ownership was transferred"] })
    }
    if (values.transferDate > todayIso()) {
      throw new ApiError(400, "Validation failed", { transferDate: ["Can't be in the future"] })
    }
    transferDate = new Date(`${values.transferDate}T00:00:00+05:30`)
  }
  if ("person" in values) {
    const handed = house ? [{ block: house.block ?? "", houseNumber: house.houseNumber }] : []
    // The new person joins as an owner (change owner) or tenant, whatever the current holder's role.
    await assertCanPlace(society, values.person.email, expected, handed)
    await assertNoPendingInvite(values.person.email, handed)
    // The house goes from the current owner to the new one, so only someone else holding it counts.
    const reveal = isRequestReviewer(role)
    await assertHousesAvailable(societyId, target.role, handed, [target._id], { reveal })
    await assertNoPendingHolder(societyId, target.role, handed, { reveal })
  }

  const request = await Request.create({
    type: values.type,
    society: societyId,
    requestedBy: actor.user?._id,
    user: target._id,
    role: target.role,
    block: house?.block || undefined,
    houseNumber: house?.houseNumber,
    person: "person" in values ? values.person : undefined,
    transferDate,
    note: values.note || undefined,
    history: [logEntry(actor, REQUEST_LOG_ACTION.CREATED, values.note)],
  })

  if (!actsDirectly(role)) return { request, applied: false }
  const { emailSent } = await applyDirect(request, actor, society)
  return { request, applied: true, emailSent }
}

/** Opens (or updates the open) occupancy change for one of an owner's houses; applied straight away for super admin/admin. */
async function raiseOccupancyChange(
  actor: Actor,
  society: SocietyRef,
  owner: UserDocument,
  house: { block?: string | null; houseNumber: string; occupancy?: string | null },
  values: Extract<RaiseRequestValues, { type: "occupancy_change" }>
) {
  const ref: HouseRef = { block: house.block ?? "", houseNumber: house.houseNumber }
  await assertNoPendingSale(owner._id, ref)
  if (house.occupancy === values.occupancy) {
    throw new ApiError(409, "This is already the house occupancy", { occupancy: ["Already set"] })
  }
  // Rented: the tenant is invited to the house together with the change (one approval, one email).
  const rented = values.occupancy === OCCUPANCY.RENTED
  if (rented && !values.tenant) {
    throw new ApiError(400, "Validation failed", { tenant: ["Enter the tenant's name and email"] })
  }
  const tenant = rented ? values.tenant : undefined
  if (rented && !values.rentedFrom) {
    throw new ApiError(400, "Validation failed", { rentedFrom: ["Pick the date it's rented from"] })
  }
  const rentedFrom = rented ? new Date(`${values.rentedFrom}T00:00:00+05:30`) : undefined
  const existing = await Request.findOne({
    user: owner._id,
    type: REQUEST_TYPE.OCCUPANCY_CHANGE,
    status: REQUEST_STATUS.PENDING,
    ...houseFields(ref),
  })
  if (tenant) {
    // Nobody has the email, or it's a tenant of this society (who may already rent this house).
    await findAccountForHouse(society, tenant.email, UserRole.Tenant)
    // The open request being updated may already name this tenant.
    if (existing?.person?.email !== tenant.email.toLowerCase()) await assertNoPendingInvite(tenant.email, [ref])
  }
  const fields = {
    society: String(society._id),
    requestedBy: actor.user?._id,
    previousOccupancy: (house.occupancy as Occupancy | null | undefined) || undefined,
    occupancy: values.occupancy,
    role: tenant ? UserRole.Tenant : undefined,
    person: tenant,
    rentedFrom,
    note: values.note || undefined,
  }
  const isNew = !existing
  let request: RequestDocument
  if (existing) {
    existing.set(fields)
    existing.history.push(logEntry(actor, REQUEST_LOG_ACTION.UPDATED, values.note))
    request = await existing.save()
  } else {
    request = await Request.create({
      ...fields,
      type: REQUEST_TYPE.OCCUPANCY_CHANGE,
      user: owner._id,
      block: house.block || undefined,
      houseNumber: house.houseNumber,
      history: [logEntry(actor, REQUEST_LOG_ACTION.CREATED, values.note)],
    })
  }
  // Setting your own house's occupancy for the first time to Owner-occupied or Vacant needs no approval
  // (nothing to verify, nobody is invited). Rented, and changing an occupancy already set, still do.
  const firstSelfSetup =
    !!actor.user &&
    String(actor.user._id) === String(owner._id) &&
    !house.occupancy &&
    (values.occupancy === OCCUPANCY.OWNER_OCCUPIED || values.occupancy === OCCUPANCY.VACANT)
  if (!actsDirectly(actorRole(actor)) && !firstSelfSetup) return { request, applied: false }
  const { emailSent } = await applyDirect(request, actor, society, isNew)
  return { request, applied: true, emailSent }
}

// ---------------------------------------------------------------- applying and reviewing

/** Applies an approved request and marks it approved. Returns whether an invitation email went out (adds/changes). */
async function approve(request: RequestDocument, actor: Actor, societyRef?: SocietyRef) {
  const society = societyRef ?? (await Society.findById(request.society))
  if (!society) throw new ApiError(404, "Society not found")
  const target = request.user ? await User.findById(request.user) : null
  const needsTarget = () => {
    if (!target) throw new ApiError(404, "The member no longer exists")
    return target
  }
  let emailSent: boolean | undefined
  let member: UserDocument | undefined
  const house: HouseRef | null = request.houseNumber ? { block: request.block, houseNumber: request.houseNumber } : null

  switch (request.type) {
    case REQUEST_TYPE.HOUSE_ADD: {
      const user = needsTarget()
      // One owner per house: re-checked here, someone may have got the house while this waited.
      await assertHousesAvailable(String(society._id), user.role, requestHouses(request), [user._id], { reveal: true })
      await addHouses(user, requestHouses(request))
      break
    }
    case REQUEST_TYPE.HOUSE_CHANGE: {
      const user = needsTarget()
      // Requests from before members had several houses have no `from`: they replace the only house.
      const from = request.fromHouseNumber
        ? findHouse(user.houses, { block: request.fromBlock, houseNumber: request.fromHouseNumber })
        : user.houses.length === 1
          ? user.houses[0]
          : undefined
      // Re-writing the same house ("02" → "2") is fine; changing to another house they have isn't.
      if (!isRetype(findHouse(user.houses, house!), house!, from)) assertHouseFree(user, house!)
      await assertHousesAvailable(String(society._id), user.role, [house!], [user._id], { reveal: true })
      const retyped = !!from && sameHouse(from, house!)
      if (!from) {
        await addHouses(user, [house!])
        break
      }
      // A different house: who lives there is set again separately. The same house re-written keeps it.
      from.set({
        block: house!.block || undefined,
        houseNumber: house!.houseNumber,
        occupancy: retyped ? from.occupancy : undefined,
      })
      await user.save()
      break
    }
    case REQUEST_TYPE.OCCUPANCY_CHANGE: {
      const owner = needsTarget()
      const owned = house ? findHouse(owner.houses, house) : owner.houses.length === 1 ? owner.houses[0] : undefined
      if (!owned) throw new ApiError(409, `${owner.fullName} no longer has this house`)
      // Rented with a tenant named: invite them to the house first (so a failure changes nothing).
      if (request.person?.email) {
        assertSocietyActive(society)
        const tenantHouse = { block: owned.block ?? "", houseNumber: owned.houseNumber, rentedFrom: request.rentedFrom }
        const existing = await findAccountForHouse(society, request.person.email, UserRole.Tenant)
        const rentedHouse = existing ? findHouse(existing.houses, tenantHouse) : undefined
        if (existing && rentedHouse) {
          // Already rents it: just record since when.
          if (request.rentedFrom) {
            rentedHouse.set({ rentedFrom: request.rentedFrom })
            await existing.save()
          }
        } else {
          const result = await placeMember(society, {
            firstName: request.person.firstName!,
            lastName: request.person.lastName!,
            email: request.person.email,
            role: UserRole.Tenant,
            houses: [tenantHouse],
            invitedBy: request.requestedBy,
          })
          member = result.member
          emailSent = result.emailSent
        }
      }
      owned.set({ occupancy: request.occupancy })
      await owner.save()
      break
    }
    case REQUEST_TYPE.ADD_OWNER:
    case REQUEST_TYPE.ADD_TENANT:
    case REQUEST_TYPE.ADD_SECURITY:
    case REQUEST_TYPE.ADD_OTHER:
    case REQUEST_TYPE.ADD_COMMITTEE_MEMBER: {
      assertSocietyActive(society)
      await assertHousesAvailable(
        String(society._id),
        request.role as UserRole,
        requestHouses(request),
        [await accountIdByEmail(request.person!.email!)],
        { reveal: true }
      )
      // An owner/tenant already in the society gets the houses added; anyone else one new account
      // with all of them and a single invitation email.
      const result = await placeMember(society, {
        firstName: request.person!.firstName!,
        lastName: request.person!.lastName!,
        email: request.person!.email!,
        role: request.role as UserRole,
        houses: requestHouses(request),
        invitedBy: request.requestedBy,
      })
      request.user = result.member._id
      member = result.member
      emailSent = result.emailSent
      break
    }
    case REQUEST_TYPE.ADD_ADMIN: {
      // A promoted member keeps houses they already hold; nobody else may hold the new ones.
      await assertHousesAvailable(
        String(society._id),
        UserRole.Admin,
        requestHouses(request),
        [await accountIdByEmail(request.person!.email!)],
        { reveal: true }
      )
      // Same onboarding as the society page: admin limit, admin email, promotes a member of the same society.
      const result = await onboardSocietyAdmin(society, {
        firstName: request.person!.firstName!,
        lastName: request.person!.lastName!,
        email: request.person!.email!,
      })
      // Houses the admin lives in (a promoted member may already have some of them).
      const newHouses = requestHouses(request).filter((item) => !findHouse(result.admin.houses, item))
      if (newHouses.length) await addHouses(result.admin, newHouses)
      request.user = result.admin._id
      member = result.admin
      emailSent = result.emailSent
      break
    }
    case REQUEST_TYPE.REMOVE_OWNER:
    case REQUEST_TYPE.REMOVE_TENANT: {
      // Only that house is taken away; the account is deactivated once they have none left.
      const target = needsTarget()
      if (house) await removeHouse(target, house)
      else await deactivateMember(target)
      break
    }
    case REQUEST_TYPE.CHANGE_OWNER:
    case REQUEST_TYPE.CHANGE_TENANT: {
      const old = needsTarget()
      assertSocietyActive(society)
      const oldHouse = house ? findHouse(old.houses, house) : undefined
      if (house && !oldHouse) throw new ApiError(409, `${old.fullName} no longer has this house`)
      // The house leaves the old owner; nobody else may hold it.
      if (house) await assertHousesAvailable(String(society._id), old.role, [house], [old._id], { reveal: true })
      // The new person takes over the house as owner (change owner) or tenant, keeping its occupancy;
      // the old holder loses it. An admin / committee member handing over their house stays staff.
      const isOwnerChange = request.type === REQUEST_TYPE.CHANGE_OWNER
      const result = await placeMember(society, {
        firstName: request.person!.firstName!,
        lastName: request.person!.lastName!,
        email: request.person!.email!,
        role: isOwnerChange ? UserRole.Owner : UserRole.Tenant,
        houses: house
          ? [{ ...house, occupancy: isOwnerChange ? (oldHouse?.occupancy as Occupancy | undefined) : undefined }]
          : [],
        invitedBy: request.requestedBy,
      })
      // A sold house stays on the old holder's profile ("Sold out") while they keep other houses here.
      const soldTo = isOwnerChange ? fullName(request.person as { firstName: string; lastName: string }) : undefined
      const staff = old.role === UserRole.Admin || old.role === UserRole.CommitteeMember
      if (house) await removeHouse(old, house, { soldTo, transferredOn: request.transferDate, keepAccount: staff })
      else if (!staff) await deactivateMember(old)
      emailSent = result.emailSent
      break
    }
  }

  const entry = logEntry(actor, REQUEST_LOG_ACTION.APPROVED)
  request.set({ status: REQUEST_STATUS.APPROVED, reviewedBy: entry.by, reviewedAt: entry.at })
  request.history.push(entry)
  await request.save()
  return { emailSent, member }
}

/**
 * Super admin / admin: applies a request they raised straight away (no approval) and logs it as approved by them.
 * If applying fails, a request created for this action is removed so no stray pending request is left behind.
 */
async function applyDirect(request: RequestDocument, actor: Actor, society: SocietyRef, isNew = true) {
  try {
    return await approve(request, actor, society)
  } catch (error) {
    if (isNew) await Request.deleteOne({ _id: request._id })
    throw error
  }
}

/** Super admin: every society. Admin/committee: their own society. Everyone else: only requests they raised. */
function visibleRequestsFilter(actor: Actor): QueryFilter<RequestDoc> {
  if (actor.kind === "super-admin") return {}
  const { role, society, _id } = actor.user
  if (isRequestReviewer(role) && society) return { society: society.toString() }
  return { requestedBy: _id }
}

/** Throws unless the caller reviews requests; returns the society they may review in (none = any). */
function reviewScope(actor: Actor): QueryFilter<RequestDoc> {
  if (actor.kind === "super-admin") return {}
  const { role, society } = actor.user
  if (isRequestReviewer(role) && society) return { society: society.toString() }
  throw new ApiError(403, "You can't review requests")
}

/** Nobody reviews a request they raised or that is about themselves. */
const isOwnRequest = (request: { requestedBy?: unknown; user?: unknown }, actor: Actor) =>
  !!actor.user && [request.requestedBy, request.user].some((id) => id && String(id) === actor.user!._id.toString())

type PopulatedUser = {
  _id: unknown
  firstName: string
  lastName: string
  email: string
  role: string
  houses?: { block?: string | null; houseNumber: string; occupancy?: string | null }[]
}

/** Requests the caller may see: pending ones oldest first, any other view newest first. */
export async function listRequests(
  actor: Actor,
  { status, type, societyId, sortBy, sortDir, page, limit }: ListRequestsQuery
) {
  const filter: QueryFilter<RequestDoc> = { ...visibleRequestsFilter(actor) }
  if (status) filter.status = status
  if (type) filter.type = type
  if (societyId && actor.kind === "super-admin") filter.society = societyId
  const reviewer = actor.kind === "super-admin" || isRequestReviewer(actor.user.role)

  await connectDB()
  // The pending queue is worked oldest first; any other view shows the newest first.
  const dir = sortDir ? (sortDir === "asc" ? 1 : -1) : status === REQUEST_STATUS.PENDING ? 1 : -1
  const skip = (page - 1) * limit

  // Sorting by the requester's name needs their user document, so find the page's ids with a lookup first.
  let query = Request.find(filter)
  let order: string[] | undefined
  if (sortBy === "requestedBy") {
    const rows = await Request.aggregate<{ _id: unknown }>([
      { $match: Request.find(filter).cast(Request, filter) },
      { $lookup: { from: "users", localField: "requestedBy", foreignField: "_id", as: "requester" } },
      {
        $addFields: {
          // No requester = the super admin key; sorted as "Super admin".
          requesterName: {
            $toLower: {
              $ifNull: [
                {
                  $concat: [
                    { $arrayElemAt: ["$requester.firstName", 0] },
                    " ",
                    { $arrayElemAt: ["$requester.lastName", 0] },
                  ],
                },
                "super admin", // matches how it is shown: "Super Admin"
              ],
            },
          },
        },
      },
      { $sort: { requesterName: dir, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $project: { _id: 1 } },
    ])
    order = rows.map((row) => String(row._id))
    query = Request.find({ _id: { $in: order } })
  } else {
    query = query.sort({ createdAt: dir }).skip(skip).limit(limit)
  }

  const userFields = "firstName lastName email role houses"
  const [found, total] = await Promise.all([
    query
      .populate<{ user: PopulatedUser | null }>("user", userFields)
      .populate<{ requestedBy: PopulatedUser | null }>("requestedBy", "firstName lastName email role")
      .populate<{ society: { _id: unknown; name: string; blocks?: { name?: string | null }[] } | null }>("society", "name blocks"),
    Request.countDocuments(filter),
  ])
  const requests = order ? order.map((id) => found.find((request) => String(request._id) === id)!).filter(Boolean) : found

  const data = requests.map((request) => {
    const raw = request as unknown as RequestDocument
    const ids = { requestedBy: request.requestedBy?._id, user: request.user?._id }
    return {
      ...toRequestItem(raw),
      user: request.user && {
        id: String(request.user._id),
        fullName: fullName(request.user),
        email: request.user.email,
        role: request.user.role as UserRole,
        houses: toMemberHouses(request.user.houses),
      },
      requestedBy: request.requestedBy
        ? { id: String(request.requestedBy._id), fullName: fullName(request.requestedBy), role: request.requestedBy.role as UserRole }
        : null,
      society: request.society && {
        id: String(request.society._id),
        name: request.society.name,
        /** Named blocks, for editing the request's houses. */
        blocks: (request.society.blocks ?? []).map((block) => block.name).filter((name): name is string => !!name),
      },
      canReview: reviewer && request.status === REQUEST_STATUS.PENDING && !isOwnRequest(ids, actor),
      /** The requester or a reviewer may edit it while it's pending. */
      canEdit: canEditRequest({ status: request.status, requestedBy: ids.requestedBy, society: request.society?._id }, actor),
    }
  })
  return { data, page, limit, total }
}

export type RequestRow = Awaited<ReturnType<typeof listRequests>>["data"][number]

// ---------------------------------------------------------------- editing a pending request

/** The requester, and reviewers (super admin; admins / committee members of the society) may edit a pending request. */
function canEditRequest(request: { status?: string | null; requestedBy?: unknown; society?: unknown }, actor: Actor) {
  if (request.status !== REQUEST_STATUS.PENDING) return false
  if (actor.kind === "super-admin") return true
  const { role, society, _id } = actor.user
  if (isRequestReviewer(role) && String(society) === String(request.society)) return true
  return !!request.requestedBy && String(request.requestedBy) === String(_id)
}

const personLabel = (person?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null) =>
  person?.email ? `${`${person.firstName ?? ""} ${person.lastName ?? ""}`.trim()} <${person.email}>` : "none"
const housesLabel = (houses: readonly HouseRef[]) =>
  houses.map((house) => formatHouse(house.block, house.houseNumber)).join(", ") || "none"
// Exact: re-writing a house ("02" → "2") counts as a change worth saving.
const sameHouses = (a: readonly HouseRef[], b: readonly HouseRef[]) =>
  a.length === b.length && a.every((house) => b.some((other) => exactSameHouse(house, other)))
const samePerson = (a?: PersonValues | null, b?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null) =>
  !!a && !!b && a.firstName === b.firstName && a.lastName === b.lastName && a.email.toLowerCase() === (b.email ?? "").toLowerCase()
const dayOf = (date?: Date | null) => (date ? date.toISOString().slice(0, 10) : "")

/**
 * Edits a pending request. The fields depend on its type (houses, person, transfer date, occupancy / tenant,
 * note) and go through the same checks as when it was raised. The change is logged ("Edited") with who,
 * when and what changed.
 */
export async function editRequest(actor: Actor, requestId: string, values: EditRequestValues) {
  await connectDB()
  const request = isObjectId(requestId) ? await Request.findOne({ _id: requestId, ...visibleRequestsFilter(actor) }) : null
  if (!request) throw new ApiError(404, "Request not found")
  if (request.status !== REQUEST_STATUS.PENDING) throw new ApiError(409, "Only pending requests can be edited")
  if (!canEditRequest(request, actor)) throw new ApiError(403, "You can't edit this request")
  const society = await Society.findById(request.society)
  if (!society) throw new ApiError(404, "Society not found")
  assertSocietyActive(society)

  const role = actorRole(actor)
  const reveal = isRequestReviewer(role)
  const societyId = String(society._id)
  const changes: string[] = []
  const type = request.type as RequestType
  const needHouses = () => {
    if (!values.houseNumber) throw new ApiError(400, "Validation failed", { houseNumber: ["House number is required"] })
    return payloadHouses(values)
  }
  const updatePerson = (person: PersonValues | undefined, label: string) => {
    if (!person) throw new ApiError(400, "Validation failed", { "person.email": ["Enter the name and email"] })
    if (!samePerson(person, request.person)) {
      changes.push(`${label}: ${personLabel(request.person)} → ${personLabel(person)}`)
      request.set({ person })
    }
    return person
  }

  switch (type) {
    case REQUEST_TYPE.HOUSE_ADD:
    case REQUEST_TYPE.HOUSE_CHANGE: {
      const houses = needHouses()
      if (type === REQUEST_TYPE.HOUSE_CHANGE && houses.length > 1) {
        throw new ApiError(400, "Validation failed", { moreHouses: ["Change one house at a time"] })
      }
      const user = await User.findById(request.user)
      if (!user) throw new ApiError(404, "The member no longer exists")
      await assertValidBlocks(societyId, houses)
      const from = request.fromHouseNumber ? { block: request.fromBlock ?? "", houseNumber: request.fromHouseNumber } : null
      houses.forEach((house, index) => {
        const existing = findHouse(user.houses, house)
        if (existing && !isRetype(existing, house, from)) {
          throw new ApiError(409, `${formatHouse(house.block, house.houseNumber)} is already one of ${user.fullName}'s verified houses`, {
            [housePath(index)]: ["Already verified"],
          })
        }
      })
      for (const [index, house] of houses.entries()) {
        const duplicate = await Request.exists({
          _id: { $ne: request._id },
          user: user._id,
          type: { $in: HOUSE_REQUEST_TYPES },
          status: REQUEST_STATUS.PENDING,
          ...anyRequestHouse(house),
        })
        if (duplicate) {
          throw new ApiError(409, `A request for ${formatHouse(house.block, house.houseNumber)} is already waiting for approval`, {
            [housePath(index)]: ["Already requested"],
          })
        }
      }
      await assertHousesAvailable(societyId, user.role, houses, [user._id], { reveal })
      await assertNoPendingHolder(societyId, user.role, houses, { exceptUser: user._id, exceptRequestId: request._id, reveal })
      const before = requestHouses(request)
      if (!sameHouses(before, houses)) {
        changes.push(`House: ${housesLabel(before)} → ${housesLabel(houses)}`)
        request.set(requestHouseFields(houses))
      }
      break
    }

    case REQUEST_TYPE.ADD_OWNER:
    case REQUEST_TYPE.ADD_TENANT:
    case REQUEST_TYPE.ADD_SECURITY:
    case REQUEST_TYPE.ADD_OTHER:
    case REQUEST_TYPE.ADD_COMMITTEE_MEMBER:
    case REQUEST_TYPE.ADD_ADMIN: {
      const memberRole = request.role as UserRole
      const person = updatePerson(values.person, "Person")
      let houses = canHaveHouses(memberRole) && values.houseNumber ? payloadHouses(values) : []
      if (isHouseRole(memberRole) && !houses.length) {
        throw new ApiError(400, "Validation failed", { houseNumber: ["House number is required"] })
      }
      // An owner's tenant only gets the owner's own houses.
      if (role === UserRole.Owner && actor.user) {
        const own = actor.user.houses
        houses = houses.map((house, index) => {
          const found = findHouse(own, house)
          if (!found) throw new ApiError(400, "Validation failed", { [housePath(index)]: ["Not one of your houses"] })
          return { block: found.block ?? "", houseNumber: found.houseNumber }
        })
      }
      if (houses.length) await assertValidBlocks(societyId, houses)
      if (type !== REQUEST_TYPE.ADD_ADMIN) await assertCanPlace(society, person.email, memberRole, houses)
      await assertNoPendingInvite(person.email, houses, request._id)
      await assertHousesAvailable(societyId, memberRole, houses, [await accountIdByEmail(person.email)], { reveal })
      await assertNoPendingHolder(societyId, memberRole, houses, { exceptRequestId: request._id, reveal })
      const before = requestHouses(request)
      if (!sameHouses(before, houses)) {
        changes.push(`House: ${housesLabel(before)} → ${housesLabel(houses)}`)
        request.set(requestHouseFields(houses))
      }
      break
    }

    case REQUEST_TYPE.CHANGE_OWNER:
    case REQUEST_TYPE.CHANGE_TENANT: {
      const target = await User.findById(request.user)
      if (!target) throw new ApiError(404, "The member no longer exists")
      const person = updatePerson(values.person, type === REQUEST_TYPE.CHANGE_OWNER ? "New owner" : "New tenant")
      const handed = requestHouses(request)
      const newRole = type === REQUEST_TYPE.CHANGE_OWNER ? UserRole.Owner : UserRole.Tenant
      await assertCanPlace(society, person.email, newRole, handed)
      await assertNoPendingInvite(person.email, handed, request._id)
      await assertHousesAvailable(societyId, target.role, handed, [target._id], { reveal })
      await assertNoPendingHolder(societyId, target.role, handed, { exceptRequestId: request._id, reveal })
      if (type === REQUEST_TYPE.CHANGE_OWNER) {
        if (!values.transferDate) {
          throw new ApiError(400, "Validation failed", { transferDate: ["Pick the date ownership was transferred"] })
        }
        if (values.transferDate > todayIso()) throw new ApiError(400, "Validation failed", { transferDate: ["Can't be in the future"] })
        const next = new Date(`${values.transferDate}T00:00:00+05:30`)
        if (dayOf(request.transferDate) !== dayOf(next)) {
          changes.push(
            `Transfer date: ${request.transferDate ? formatDate(request.transferDate) : "none"} → ${formatDate(next)}`
          )
          request.set({ transferDate: next })
        }
      }
      break
    }

    case REQUEST_TYPE.OCCUPANCY_CHANGE: {
      if (!values.occupancy) throw new ApiError(400, "Validation failed", { occupancy: ["Select an occupancy"] })
      const owner = await User.findById(request.user)
      const house = owner ? findHouse(owner.houses, { block: request.block, houseNumber: request.houseNumber }) : undefined
      if (!owner || !house) throw new ApiError(409, "The member no longer has this house")
      if (house.occupancy === values.occupancy) {
        throw new ApiError(409, "This is already the house occupancy", { occupancy: ["Already set"] })
      }
      if (values.occupancy !== request.occupancy) {
        const label = (value?: string | null) => (value ? OCCUPANCY_LABELS[value as Occupancy] : "none")
        changes.push(`Occupancy: ${label(request.occupancy)} → ${label(values.occupancy)}`)
        request.set({ occupancy: values.occupancy })
      }
      // Rented names the tenant to invite; any other occupancy has none.
      if (values.occupancy === OCCUPANCY.RENTED) {
        if (!values.tenant) throw new ApiError(400, "Validation failed", { tenant: ["Enter the tenant's name and email"] })
        await findAccountForHouse(society, values.tenant.email, UserRole.Tenant)
        await assertNoPendingInvite(values.tenant.email, [{ block: house.block ?? "", houseNumber: house.houseNumber }], request._id)
        if (!samePerson(values.tenant, request.person)) {
          changes.push(`Tenant: ${personLabel(request.person)} → ${personLabel(values.tenant)}`)
          request.set({ person: values.tenant, role: UserRole.Tenant })
        }
        if (!values.rentedFrom) throw new ApiError(400, "Validation failed", { rentedFrom: ["Pick the date it's rented from"] })
        const from = new Date(`${values.rentedFrom}T00:00:00+05:30`)
        if (dayOf(request.rentedFrom) !== dayOf(from)) {
          changes.push(`Rented from: ${request.rentedFrom ? formatDate(request.rentedFrom) : "none"} → ${formatDate(from)}`)
          request.set({ rentedFrom: from })
        }
      } else if (request.person?.email) {
        changes.push(`Tenant: ${personLabel(request.person)} → none`)
        request.set({ person: undefined, role: undefined, rentedFrom: undefined })
      }
      break
    }

    case REQUEST_TYPE.REMOVE_OWNER:
    case REQUEST_TYPE.REMOVE_TENANT:
      // Only the note can change.
      break
  }

  if ((values.note || "") !== (request.note ?? "")) {
    changes.push(values.note ? `Note: “${values.note}”` : "Note removed")
    request.set({ note: values.note || undefined })
  }
  if (!changes.length) throw new ApiError(409, "Nothing was changed")

  // History reasons are capped at 200 characters.
  const summary = changes.join("; ")
  request.history.push(logEntry(actor, REQUEST_LOG_ACTION.EDITED, summary.length > 200 ? `${summary.slice(0, 197)}…` : summary))
  await request.save()
  return { request, changes }
}

/** Approves (applies) or rejects a pending request. */
export async function reviewRequest(actor: Actor, requestId: string, { action, reason }: ReviewRequestValues) {
  const scope = reviewScope(actor)
  await connectDB()
  const request = isObjectId(requestId) ? await Request.findOne({ _id: requestId, ...scope }) : null
  if (!request) throw new ApiError(404, "Request not found")
  if (request.status !== REQUEST_STATUS.PENDING) throw new ApiError(409, "This request has already been reviewed")
  if (isOwnRequest(request, actor)) throw new ApiError(403, "You can't review your own request")

  if (action === "reject") {
    const entry = logEntry(actor, REQUEST_LOG_ACTION.REJECTED, reason)
    // Only one reviewer can decide: the update applies only while the request is still pending.
    const rejected = await Request.findOneAndUpdate(
      { _id: request._id, status: REQUEST_STATUS.PENDING, reviewing: { $ne: true } },
      {
        $set: {
          status: REQUEST_STATUS.REJECTED,
          reviewedBy: entry.by,
          reviewedAt: entry.at,
          rejectionReason: reason || undefined,
        },
        $push: { history: entry },
      },
      { returnDocument: "after" }
    )
    if (!rejected) throw new ApiError(409, "This request has already been reviewed")
    return { request: rejected, emailSent: undefined }
  }

  // Claim the request so a second reviewer can't approve or reject it at the same time.
  const claimed = await Request.updateOne(
    { _id: request._id, status: REQUEST_STATUS.PENDING, reviewing: { $ne: true } },
    { $set: { reviewing: true } }
  )
  if (!claimed.modifiedCount) throw new ApiError(409, "This request has already been reviewed")
  try {
    const { emailSent } = await approve(request, actor)
    return { request, emailSent }
  } finally {
    await Request.updateOne({ _id: request._id }, { $unset: { reviewing: 1 } })
  }
}
