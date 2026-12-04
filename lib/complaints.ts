import type { QueryFilter } from "mongoose"
import { ApiError } from "@/lib/api"
import type { Actor } from "@/lib/auth/actor"
import {
  COMPLAINT_LOG_ACTION,
  COMPLAINT_STATUS,
  COMPLAINT_STATUS_LABELS,
  type ComplaintCategory,
  type ComplaintLogAction,
  type ComplaintPriority,
  type ComplaintStatus,
} from "@/lib/constants/complaints"
import { formatHouse, isRequestReviewer } from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import { connectDB } from "@/lib/db"
import { findHouse, parseHouseKey, sameHouse, type HouseRef } from "@/lib/houses"
import { assertSocietyActive } from "@/lib/member-account"
import { isObjectId } from "@/lib/society"
import type { ListComplaintsQuery, RaiseComplaintValues, UpdateComplaintValues } from "@/lib/validations/complaint"
import { Complaint, type ComplaintDoc, type ComplaintDocument } from "@/models/complaint"
import { Society } from "@/models/society"

/** Super admin, admins and committee members work on complaints; everyone else sees their own. */
export const canManageComplaints = (actor: Actor) => actor.kind === "super-admin" || isRequestReviewer(actor.user.role)

function logEntry(actor: Actor, action: ComplaintLogAction, status?: ComplaintStatus, note?: string) {
  return {
    action,
    status,
    by: actor.user?._id,
    name: actor.user ? actor.user.fullName : "Super Admin",
    role: actor.user?.role ?? UserRole.SuperAdmin,
    at: new Date(),
    note: note || undefined,
  }
}

type Populated = { _id: unknown; firstName: string; lastName: string; email: string; role: string } | null

function toComplaintItem(complaint: ComplaintDocument & { raisedBy: unknown }, actor: Actor) {
  const raiser = complaint.raisedBy as unknown as Populated
  const mine = !!actor.user && !!raiser && String(raiser._id) === actor.user._id.toString()
  const status = complaint.status as ComplaintStatus
  const manager = canManageComplaints(actor)
  return {
    id: complaint._id.toString(),
    category: complaint.category as ComplaintCategory,
    title: complaint.title,
    description: complaint.description ?? null,
    priority: complaint.priority as ComplaintPriority,
    status,
    block: complaint.block ?? null,
    houseNumber: complaint.houseNumber ?? null,
    raisedBy: raiser
      ? { id: String(raiser._id), fullName: `${raiser.firstName} ${raiser.lastName}`.trim(), email: raiser.email, role: raiser.role as UserRole }
      : null,
    createdAt: (complaint.get("createdAt") as Date).toISOString(),
    resolvedAt: complaint.resolvedAt?.toISOString() ?? null,
    history: (complaint.history ?? []).map((entry) => ({
      action: entry.action as ComplaintLogAction,
      status: (entry.status as ComplaintStatus | undefined) ?? null,
      name: entry.name,
      role: entry.role as UserRole,
      at: entry.at.toISOString(),
      note: entry.note ?? null,
    })),
    /** Staff can move it to any status, also back from Closed (every change is logged). */
    canUpdate: manager,
    /** The raiser can withdraw it while it's still open. */
    canWithdraw: mine && status === COMPLAINT_STATUS.OPEN,
    /** The raiser can reopen it when it's resolved or closed but the problem is back (or it was closed by mistake). */
    canReopen: mine && (status === COMPLAINT_STATUS.RESOLVED || status === COMPLAINT_STATUS.CLOSED),
  }
}

export type ComplaintItem = ReturnType<typeof toComplaintItem>

function visibleFilter(actor: Actor): QueryFilter<ComplaintDoc> {
  if (actor.kind === "super-admin") return {}
  if (isRequestReviewer(actor.user.role) && actor.user.society) return { society: actor.user.society.toString() }
  return { raisedBy: actor.user._id }
}

/** Complaints the caller may see, newest first. */
export async function listComplaints(actor: Actor, { status, category, societyId, page, limit }: ListComplaintsQuery) {
  const filter: QueryFilter<ComplaintDoc> = { ...visibleFilter(actor) }
  if (status) filter.status = status
  if (category) filter.category = category
  if (societyId && actor.kind === "super-admin") filter.society = societyId
  await connectDB()
  const [complaints, total] = await Promise.all([
    Complaint.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("raisedBy", "firstName lastName email role")
      .populate<{ society: { _id: unknown; name: string } | null }>("society", "name"),
    Complaint.countDocuments(filter),
  ])
  const data = complaints.map((complaint) => ({
    ...toComplaintItem(complaint as unknown as ComplaintDocument, actor),
    society: complaint.society && { id: String(complaint.society._id), name: complaint.society.name },
  }))
  return { data, page, limit, total }
}

/** Any member of a society raises a complaint, about one of their houses or a common area. */
export async function raiseComplaint(actor: Actor, values: RaiseComplaintValues) {
  if (!actor.user?.society) throw new ApiError(409, "You aren't linked to a society, so you can't raise complaints")
  const user = actor.user
  await connectDB()
  const society = await Society.findById(user.society)
  if (!society) throw new ApiError(404, "Society not found")
  assertSocietyActive(society)

  let house: HouseRef | undefined
  if (values.house) {
    const own = findHouse(user.houses, parseHouseKey(values.house))
    if (!own) throw new ApiError(400, "Validation failed", { house: ["Pick one of your houses or Common area"] })
    house = { block: own.block ?? "", houseNumber: own.houseNumber }
  }

  return Complaint.create({
    society: society._id,
    raisedBy: user._id,
    category: values.category,
    title: values.title,
    description: values.description || undefined,
    priority: values.priority,
    block: house?.block || undefined,
    houseNumber: house?.houseNumber,
    history: [logEntry(actor, COMPLAINT_LOG_ACTION.CREATED, COMPLAINT_STATUS.OPEN)],
  })
}

/** Staff change the status (with a note); the raiser withdraws an open complaint or reopens a resolved one. */
export async function updateComplaint(actor: Actor, complaintId: string, { action, status, note }: UpdateComplaintValues) {
  await connectDB()
  const complaint = isObjectId(complaintId) ? await Complaint.findOne({ _id: complaintId, ...visibleFilter(actor) }) : null
  if (!complaint) throw new ApiError(404, "Complaint not found")
  const mine = !!actor.user && String(complaint.raisedBy) === actor.user._id.toString()
  const current = complaint.status as ComplaintStatus

  if (action === "status") {
    if (!canManageComplaints(actor)) throw new ApiError(403, "Only the admin or committee can change a complaint's status")
    if (!status) throw new ApiError(400, "Validation failed", { status: ["Pick a status"] })
    if (status === current) throw new ApiError(409, `It's already ${COMPLAINT_STATUS_LABELS[status].toLowerCase()}`, { status: ["Already set"] })
    // Any status can be set again (e.g. back to Open after a mistake); the log keeps every change.
    complaint.set({
      status,
      resolvedAt:
        status === COMPLAINT_STATUS.RESOLVED
          ? new Date()
          : status === COMPLAINT_STATUS.CLOSED
            ? complaint.resolvedAt
            : undefined,
    })
    complaint.history.push(logEntry(actor, COMPLAINT_LOG_ACTION.STATUS, status, note))
  } else if (action === "withdraw") {
    if (!mine) throw new ApiError(403, "Only the person who raised it can withdraw it")
    if (current !== COMPLAINT_STATUS.OPEN) throw new ApiError(409, "Only open complaints can be withdrawn")
    complaint.set({ status: COMPLAINT_STATUS.CLOSED })
    complaint.history.push(logEntry(actor, COMPLAINT_LOG_ACTION.WITHDRAWN, COMPLAINT_STATUS.CLOSED, note))
  } else {
    if (!mine) throw new ApiError(403, "Only the person who raised it can reopen it")
    if (current !== COMPLAINT_STATUS.RESOLVED && current !== COMPLAINT_STATUS.CLOSED) {
      throw new ApiError(409, "Only resolved or closed complaints can be reopened")
    }
    complaint.set({ status: COMPLAINT_STATUS.OPEN, resolvedAt: undefined })
    complaint.history.push(logEntry(actor, COMPLAINT_LOG_ACTION.REOPENED, COMPLAINT_STATUS.OPEN, note))
  }
  await complaint.save()
  return complaint
}

/** Complaints about one house (staff's house detail page), newest first. */
export async function listHouseComplaints(societyId: unknown, house: HouseRef) {
  await connectDB()
  const complaints = await Complaint.find({ society: String(societyId), houseNumber: { $exists: true } })
    .sort({ createdAt: -1 })
    .populate<{ raisedBy: Populated }>("raisedBy", "firstName lastName")
  return complaints
    .filter((complaint) => sameHouse(complaint, house))
    .map((complaint) => ({
      id: complaint._id.toString(),
      category: complaint.category as ComplaintCategory,
      title: complaint.title,
      status: complaint.status as ComplaintStatus,
      priority: complaint.priority as ComplaintPriority,
      house: formatHouse(complaint.block, complaint.houseNumber),
      raisedBy: complaint.raisedBy ? `${complaint.raisedBy.firstName} ${complaint.raisedBy.lastName}`.trim() : "—",
      createdAt: (complaint.get("createdAt") as Date).toISOString(),
    }))
}
