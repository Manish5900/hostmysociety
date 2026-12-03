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
import { findHouse, houseKey, payloadHouses, requestHouses, sameHouse, type HouseRef } from "@/lib/houses"
import {
  addHouses,
  assertEmailFree,
  assertHouseFree,
  assertHousesUnclaimed,
  assertSocietyActive,
  deactivateMember,
  findAccountForHouse,
  placeMember,
  removeHouse,
  type SocietyRef,
} from "@/lib/member-account"
import { isObjectId } from "@/lib/society"
import { onboardSocietyAdmin } from "@/lib/society-admin"
import type {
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
  const [houseRequests, occupancyRequests, changeOwnerRequests] = await Promise.all([
    Request.find({ ...notApproved, type: { $in: HOUSE_REQUEST_TYPES } }).sort({ createdAt: -1 }).limit(20),
    isOwner ? Request.find({ ...notApproved, type: REQUEST_TYPE.OCCUPANCY_CHANGE }).sort({ createdAt: -1 }).limit(50) : [],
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
  houses.forEach((house, index) => {
    if (findHouse(user.houses, house)) {
      throw new ApiError(409, `${formatHouse(house.block, house.houseNumber)} is already one of your verified houses`, {
        [housePath(index)]: ["Already verified"],
      })
    }
  })
  if (from && !findHouse(user.houses, from)) throw new ApiError(404, "That house isn't one of your verified houses")
  if (from) await assertNoPendingSale(user._id, from)

  const type = from ? REQUEST_TYPE.HOUSE_CHANGE : REQUEST_TYPE.HOUSE_ADD
  assertCanRaise(user.role as UserRole, type)
  // Admins' own houses apply without review, so make sure nobody else already has them.
  if (actsDirectly(user.role)) await assertHousesUnclaimed(user.society, houses, user._id)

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
async function assertNoPendingInvite(email: string, houses: readonly HouseRef[] = []) {
  const base = { status: REQUEST_STATUS.PENDING, "person.email": email.toLowerCase() }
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
  const targetId = values.memberId ?? (role === UserRole.Owner ? actor.user?._id.toString() : undefined)
  if (!targetId) throw new ApiError(400, "Validation failed", { memberId: ["Select a member"] })
  const target = await User.findOne({ _id: targetId, society: societyId, isActive: true })
  if (!target) throw new ApiError(404, "Member not found")
  const expected = targetRole(values.type)
  if (target.role !== expected) {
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
  if ("person" in values) {
    const handed = house ? [{ block: house.block ?? "", houseNumber: house.houseNumber }] : []
    await assertCanPlace(society, values.person.email, target.role as UserRole, handed)
    await assertNoPendingInvite(values.person.email, handed)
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
  if (!actsDirectly(actorRole(actor))) return { request, applied: false }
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
    case REQUEST_TYPE.HOUSE_ADD:
      await addHouses(needsTarget(), requestHouses(request))
      break
    case REQUEST_TYPE.HOUSE_CHANGE: {
      const user = needsTarget()
      assertHouseFree(user, house!)
      // Requests from before members had several houses have no `from`: they replace the only house.
      const from = request.fromHouseNumber
        ? findHouse(user.houses, { block: request.fromBlock, houseNumber: request.fromHouseNumber })
        : user.houses.length === 1
          ? user.houses[0]
          : undefined
      if (!from) {
        await addHouses(user, [house!])
        break
      }
      // A different house: who lives there is set again separately.
      from.set({ block: house!.block || undefined, houseNumber: house!.houseNumber, occupancy: undefined })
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
        const tenantHouse = { block: owned.block ?? "", houseNumber: owned.houseNumber }
        const existing = await findAccountForHouse(society, request.person.email, UserRole.Tenant)
        if (!existing || !findHouse(existing.houses, tenantHouse)) {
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
      // The new person takes over the house (keeping its occupancy); the old one loses it.
      const result = await placeMember(society, {
        firstName: request.person!.firstName!,
        lastName: request.person!.lastName!,
        email: request.person!.email!,
        role: old.role as UserRole,
        houses: house
          ? [{ ...house, occupancy: old.role === UserRole.Owner ? (oldHouse?.occupancy as Occupancy | undefined) : undefined }]
          : [],
        invitedBy: request.requestedBy,
      })
      // A sold house stays on the old owner's profile ("Sold out") while they own other houses here.
      const soldTo = old.role === UserRole.Owner ? fullName(request.person as { firstName: string; lastName: string }) : undefined
      if (house) await removeHouse(old, house, { soldTo })
      else await deactivateMember(old)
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
      .populate<{ society: { _id: unknown; name: string } | null }>("society", "name"),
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
      society: request.society && { id: String(request.society._id), name: request.society.name },
      canReview: reviewer && request.status === REQUEST_STATUS.PENDING && !isOwnRequest(ids, actor),
    }
  })
  return { data, page, limit, total }
}

export type RequestRow = Awaited<ReturnType<typeof listRequests>>["data"][number]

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
