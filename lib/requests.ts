import type { QueryFilter } from "mongoose"
import { ApiError } from "@/lib/api"
import { actorRole, type Actor } from "@/lib/auth/actor"
import {
  actsDirectly,
  addRequestType,
  canRaiseRequest,
  canRequestHouse,
  CHANGE_REQUEST_TYPES,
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
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import {
  assertEmailFree,
  assertSocietyActive,
  createMemberAccount,
  deactivateMember,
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
import { User, type UserDocument } from "@/models/user"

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
    role: (request.role as UserRole | undefined) ?? null,
    person: request.person?.email
      ? { firstName: request.person.firstName!, lastName: request.person.lastName!, email: request.person.email }
      : null,
    occupancy: (request.occupancy as Occupancy | undefined) ?? null,
    previousOccupancy: (request.previousOccupancy as Occupancy | undefined) ?? null,
    note: request.note ?? null,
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

/**
 * House details for the signed-in user's profile: the verified house (from the account),
 * their latest house request if still open or rejected, and (owners) occupancy with its latest request.
 */
export async function getMyHouse(user: UserDocument) {
  await connectDB()
  const latestOf = (types: readonly RequestType[]) =>
    Request.findOne({ user: user._id, type: { $in: types } }).sort({ createdAt: -1 })
  const [house, occupancy] = await Promise.all([
    latestOf(HOUSE_REQUEST_TYPES),
    user.role === UserRole.Owner ? latestOf([REQUEST_TYPE.OCCUPANCY_CHANGE]) : null,
  ])
  // Approved requests are already reflected on the account.
  const open = (request: RequestDocument | null) =>
    request && request.status !== REQUEST_STATUS.APPROVED ? toRequestItem(request) : null

  return {
    verified: user.houseNumber ? { block: user.block ?? null, houseNumber: user.houseNumber } : null,
    request: open(house),
    occupancy: (user.occupancy as Occupancy | undefined) ?? null,
    occupancyRequest: open(occupancy),
    blocks: await getSocietyBlocks(user.society),
  }
}

/** Checks the block against the society's named blocks (when it has any). */
async function assertValidBlock(societyId: unknown, block: string) {
  const blocks = await getSocietyBlocks(societyId)
  if (blocks.length && !blocks.includes(block)) {
    throw new ApiError(400, "Validation failed", { block: [block ? "Unknown block/wing" : "Select a block/wing"] })
  }
}

/** Opens (or updates the open) House add / House change request for the signed-in user. */
export async function submitHouseRequest(user: UserDocument, { block, houseNumber }: HouseDetailsValues) {
  if (!canRequestHouse(user.role)) throw new ApiError(403, "Your account has no house")
  if (!user.society) throw new ApiError(409, "You aren't linked to a society yet")
  await assertValidBlock(user.society, block)
  if (user.houseNumber === houseNumber && (user.block ?? "") === block) {
    throw new ApiError(409, "This is already your verified house", { houseNumber: ["Already verified"] })
  }

  const type = user.houseNumber ? REQUEST_TYPE.HOUSE_CHANGE : REQUEST_TYPE.HOUSE_ADD
  assertCanRaise(user.role as UserRole, type)

  await connectDB()
  const open = { user: user._id, type: { $in: HOUSE_REQUEST_TYPES }, status: REQUEST_STATUS.PENDING }
  const isNew = !(await Request.exists(open))
  const action = isNew ? REQUEST_LOG_ACTION.CREATED : REQUEST_LOG_ACTION.UPDATED
  const request = await Request.findOneAndUpdate(
    open,
    {
      $set: {
        type,
        society: user.society,
        requestedBy: user._id,
        block: block || undefined,
        houseNumber,
      },
      $push: { history: logEntry({ kind: "user", user }, action) },
    },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
  )
  // Admins' own house details apply straight away, logged as approved by themselves.
  if (actsDirectly(user.role)) {
    const society = await Society.findById(user.society)
    await applyDirect(request!, { kind: "user", user }, society!, isNew)
    return { item: toRequestItem(request!), applied: true }
  }
  return { item: toRequestItem(request!), applied: false }
}

// ---------------------------------------------------------------- adding members

/** Throws if a pending request already invites this email. */
async function assertNoPendingInvite(email: string) {
  if (await Request.exists({ status: REQUEST_STATUS.PENDING, "person.email": email.toLowerCase() })) {
    throw new ApiError(409, `A request to invite ${email} is already waiting for approval`, {
      email: ["Already requested"],
    })
  }
}

/**
 * Records an Add … request. For committee members and owners the account is created and the invitation
 * emailed only once it's approved; super admin and admin adds are applied straight away and logged.
 */
export async function createAddRequest(
  actor: Actor,
  society: SocietyRef,
  values: PersonValues & { role: UserRole; block?: string; houseNumber?: string }
) {
  const type = addRequestType(values.role)
  if (!type) throw new ApiError(403, `A ${values.role} can't be added through a request`, { role: ["Not allowed"] })
  assertCanRaise(actorRole(actor), type)
  assertSocietyActive(society)
  // Admin onboarding does its own checks (it may promote a member of the same society).
  if (type !== REQUEST_TYPE.ADD_ADMIN) await assertEmailFree(values.email)
  await assertNoPendingInvite(values.email)
  const request = await Request.create({
    type,
    society: String(society._id),
    requestedBy: actor.user?._id,
    role: values.role,
    block: values.block || undefined,
    houseNumber: values.houseNumber || undefined,
    person: { firstName: values.firstName, lastName: values.lastName, email: values.email },
    history: [logEntry(actor, REQUEST_LOG_ACTION.CREATED)],
  })
  if (!actsDirectly(actorRole(actor))) return { request, member: undefined, emailSent: undefined }
  const { member, emailSent } = await applyDirect(request, actor, society)
  return { request, member, emailSent }
}

// ---------------------------------------------------------------- remove / change / occupancy

/** Owner/tenant the request type is about (occupancy is always an owner's). */
const targetRole = (type: string) =>
  type === REQUEST_TYPE.REMOVE_TENANT || type === REQUEST_TYPE.CHANGE_TENANT ? UserRole.Tenant : UserRole.Owner

const sameHouse = (a: { block?: string | null; houseNumber?: string | null }, b: typeof a) =>
  !!a.houseNumber && a.houseNumber === b.houseNumber && (a.block ?? "") === (b.block ?? "")

/** Throws unless the role may raise this request type (see REQUEST_TYPES_BY_ROLE). */
function assertCanRaise(role: UserRole, type: RequestType) {
  if (!canRaiseRequest(role, type)) {
    throw new ApiError(403, `You can't raise “${REQUEST_TYPE_LABELS[type]}” requests`)
  }
}

/**
 * Raises a Remove/Change owner or tenant request, or an Occupancy change (see REQUEST_TYPES_BY_ROLE).
 * Super admin and admin requests are applied (approved) straight away; others wait for a reviewer.
 * Owners only act on their own house: its tenants, handing it to a new owner, and its occupancy.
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

  if (role === UserRole.Owner) {
    const owner = actor.user!
    const ownHouse = sameHouse(owner, target)
    const allowed =
      expected === UserRole.Tenant ? ownHouse || String(target.invitedBy) === owner._id.toString() : ownHouse
    if (!allowed) throw new ApiError(403, "You can only make requests for your own house")
  }

  if (values.type === REQUEST_TYPE.OCCUPANCY_CHANGE) return raiseOccupancyChange(actor, society, target, values)

  assertSocietyActive(society)
  if (await Request.exists({ user: target._id, type: { $in: OPEN_MEMBER_CHANGE_TYPES }, status: REQUEST_STATUS.PENDING })) {
    throw new ApiError(409, `A request about ${target.fullName} is already waiting for approval`)
  }
  if ("person" in values) {
    await assertEmailFree(values.person.email)
    await assertNoPendingInvite(values.person.email)
  }

  const request = await Request.create({
    type: values.type,
    society: societyId,
    requestedBy: actor.user?._id,
    user: target._id,
    role: target.role,
    block: target.block,
    houseNumber: target.houseNumber,
    person: "person" in values ? values.person : undefined,
    note: values.note || undefined,
    history: [logEntry(actor, REQUEST_LOG_ACTION.CREATED, values.note)],
  })

  if (!actsDirectly(role)) return { request, applied: false }
  const { emailSent } = await applyDirect(request, actor, society)
  return { request, applied: true, emailSent }
}

/** Opens (or updates the open) occupancy change for an owner's house; applied straight away for super admin/admin. */
async function raiseOccupancyChange(
  actor: Actor,
  society: SocietyRef,
  owner: UserDocument,
  values: Extract<RaiseRequestValues, { type: "occupancy_change" }>
) {
  if (!owner.houseNumber) throw new ApiError(409, `${owner.fullName}'s house needs to be verified first`)
  if (owner.occupancy === values.occupancy) {
    throw new ApiError(409, "This is already the house occupancy", { occupancy: ["Already set"] })
  }
  const open = { user: owner._id, type: REQUEST_TYPE.OCCUPANCY_CHANGE, status: REQUEST_STATUS.PENDING }
  const isNew = !(await Request.exists(open))
  const action = isNew ? REQUEST_LOG_ACTION.CREATED : REQUEST_LOG_ACTION.UPDATED
  const request = await Request.findOneAndUpdate(
    open,
    {
      $push: { history: logEntry(actor, action, values.note) },
      $set: {
        society: String(society._id),
        requestedBy: actor.user?._id,
        block: owner.block,
        houseNumber: owner.houseNumber,
        previousOccupancy: owner.occupancy,
        occupancy: values.occupancy,
        note: values.note || undefined,
      },
    },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
  )
  if (!actsDirectly(actorRole(actor))) return { request: request!, applied: false }
  const { emailSent } = await applyDirect(request!, actor, society, isNew)
  return { request: request!, applied: true, emailSent }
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

  switch (request.type) {
    case REQUEST_TYPE.HOUSE_ADD:
    case REQUEST_TYPE.HOUSE_CHANGE: {
      const user = needsTarget()
      user.set({ block: request.block || undefined, houseNumber: request.houseNumber })
      await user.save()
      break
    }
    case REQUEST_TYPE.OCCUPANCY_CHANGE: {
      const owner = needsTarget()
      owner.set({ occupancy: request.occupancy })
      await owner.save()
      break
    }
    case REQUEST_TYPE.ADD_OWNER:
    case REQUEST_TYPE.ADD_TENANT:
    case REQUEST_TYPE.ADD_SECURITY:
    case REQUEST_TYPE.ADD_OTHER:
    case REQUEST_TYPE.ADD_COMMITTEE_MEMBER: {
      assertSocietyActive(society)
      const result = await createMemberAccount(society, {
        ...request.person!,
        firstName: request.person!.firstName!,
        lastName: request.person!.lastName!,
        email: request.person!.email!,
        role: request.role as UserRole,
        block: request.block,
        houseNumber: request.houseNumber,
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
      request.user = result.admin._id
      member = result.admin
      emailSent = result.emailSent
      break
    }
    case REQUEST_TYPE.REMOVE_OWNER:
    case REQUEST_TYPE.REMOVE_TENANT:
      await deactivateMember(needsTarget())
      break
    case REQUEST_TYPE.CHANGE_OWNER:
    case REQUEST_TYPE.CHANGE_TENANT: {
      const old = needsTarget()
      assertSocietyActive(society)
      // The new person takes over the same house; the old one is deactivated.
      const result = await createMemberAccount(society, {
        firstName: request.person!.firstName!,
        lastName: request.person!.lastName!,
        email: request.person!.email!,
        role: old.role as UserRole,
        block: request.block,
        houseNumber: request.houseNumber,
        invitedBy: request.requestedBy,
      })
      if (old.role === UserRole.Owner) await User.updateOne({ _id: result.member._id }, { occupancy: old.occupancy })
      await deactivateMember(old)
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
  block?: string | null
  houseNumber?: string | null
  occupancy?: string | null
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

  const userFields = "firstName lastName email role block houseNumber occupancy"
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
        block: request.user.block ?? null,
        houseNumber: request.user.houseNumber ?? null,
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
