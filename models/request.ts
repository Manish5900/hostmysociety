import mongoose, { type InferSchemaType, type Model } from "mongoose"
import { OCCUPANCY, REQUEST_LOG_ACTION, REQUEST_STATUS, REQUEST_TYPE } from "@/lib/constants/requests"
import { UserRole } from "@/lib/constants/roles"
import { apiJsonOptions } from "@/models/json"

/**
 * A change in a society that a super admin, admin or committee member has to approve
 * (see REQUEST_TYPE). Nothing changes until it is approved.
 */
const requestSchema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.values(REQUEST_TYPE), required: true, index: true },
    status: {
      type: String,
      enum: Object.values(REQUEST_STATUS),
      default: REQUEST_STATUS.PENDING,
      required: true,
      index: true,
    },
    society: { type: mongoose.Schema.Types.ObjectId, ref: "Society", required: true, index: true },
    /** Who raised it (unset when the super admin key was used, or for self-registrations). */
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    /** Raised by the new resident themselves through the society's join link / QR code. */
    selfRegistered: { type: Boolean },
    /**
     * Whom it is about: the requester for house requests, the owner/tenant to remove or replace,
     * the owner for occupancy; for adds, the account created on approval.
     */
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    /** The house: requested (house add/change), of the new member (adds) or of the person removed/replaced. */
    block: { type: String, trim: true },
    houseNumber: { type: String, trim: true },
    /**
     * Adds and house adds with several houses: every house in the request (`block`/`houseNumber` hold the
     * first). Empty on single-house requests.
     */
    houses: {
      type: [{ block: { type: String, trim: true }, houseNumber: { type: String, trim: true, required: true }, _id: false }],
      default: undefined,
    },
    /** House change: which of the member's houses is replaced. */
    fromBlock: { type: String, trim: true },
    fromHouseNumber: { type: String, trim: true },
    /** Adds: role of the new member. */
    role: { type: String, enum: Object.values(UserRole) },
    /** Adds and changes: the new person, invited on approval. */
    person: {
      type: {
        firstName: { type: String, trim: true },
        lastName: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
      },
      default: undefined,
      _id: false,
    },
    /** Occupancy change to Rented: the day the house is rented to the tenant from. */
    rentedFrom: { type: Date },
    /** Change owner: the day ownership was legally transferred (entered by whoever raises it). */
    transferDate: { type: Date },
    /** Occupancy change: from and to. */
    previousOccupancy: { type: String, enum: Object.values(OCCUPANCY) },
    occupancy: { type: String, enum: Object.values(OCCUPANCY) },
    /** Optional note from the requester. */
    note: { type: String, trim: true, maxlength: 200 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    rejectionReason: { type: String, trim: true, maxlength: 200 },
    /** Set while an approval is being applied, so a second reviewer can't decide at the same time. */
    reviewing: { type: Boolean, select: false },
    /**
     * Append-only log of who created, updated, approved or rejected the request and when.
     * Name and role are copied at that moment so the log stays readable if the account changes or is removed.
     */
    history: {
      type: [
        {
          action: { type: String, enum: Object.values(REQUEST_LOG_ACTION), required: true },
          /** Unset when the super admin key was used. */
          by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          name: { type: String, required: true },
          role: { type: String, enum: Object.values(UserRole), required: true },
          at: { type: Date, required: true },
          /** Rejection reason or requester's note. */
          reason: { type: String, trim: true, maxlength: 200 },
          _id: false,
        },
      ],
      default: [],
    },
  },
  { timestamps: true, toJSON: apiJsonOptions }
)

requestSchema.index({ society: 1, status: 1, createdAt: -1 })

export type RequestDoc = InferSchemaType<typeof requestSchema>

// In dev, drop the cached model so schema edits apply on hot reload.
if (process.env.NODE_ENV !== "production") delete mongoose.models.Request

export const Request: Model<RequestDoc> =
  (mongoose.models.Request as Model<RequestDoc>) || mongoose.model<RequestDoc>("Request", requestSchema, "requests")

export type RequestDocument = ReturnType<(typeof Request)["hydrate"]>
