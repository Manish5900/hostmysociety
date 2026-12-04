import mongoose, { type InferSchemaType, type Model } from "mongoose"
import {
  COMPLAINT_CATEGORY,
  COMPLAINT_LOG_ACTION,
  COMPLAINT_PRIORITY,
  COMPLAINT_STATUS,
} from "@/lib/constants/complaints"
import { UserRole } from "@/lib/constants/roles"
import { apiJsonOptions } from "@/models/json"

/** A complaint raised by a member of a society, worked on by its admins / committee. */
const complaintSchema = new mongoose.Schema(
  {
    society: { type: mongoose.Schema.Types.ObjectId, ref: "Society", required: true, index: true },
    raisedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    category: { type: String, enum: Object.values(COMPLAINT_CATEGORY), required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000 },
    priority: { type: String, enum: Object.values(COMPLAINT_PRIORITY), default: COMPLAINT_PRIORITY.MEDIUM, required: true },
    /** The raiser's house it's about; unset for common areas. */
    block: { type: String, trim: true },
    houseNumber: { type: String, trim: true },
    status: {
      type: String,
      enum: Object.values(COMPLAINT_STATUS),
      default: COMPLAINT_STATUS.OPEN,
      required: true,
      index: true,
    },
    resolvedAt: { type: Date },
    /** Append-only log; name and role are copied at the time so it stays readable. */
    history: {
      type: [
        {
          action: { type: String, enum: Object.values(COMPLAINT_LOG_ACTION), required: true },
          status: { type: String, enum: Object.values(COMPLAINT_STATUS) },
          by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          name: { type: String, required: true },
          role: { type: String, enum: Object.values(UserRole), required: true },
          at: { type: Date, required: true },
          note: { type: String, trim: true, maxlength: 500 },
          _id: false,
        },
      ],
      default: [],
    },
  },
  { timestamps: true, toJSON: apiJsonOptions }
)

complaintSchema.index({ society: 1, status: 1, createdAt: -1 })

export type ComplaintDoc = InferSchemaType<typeof complaintSchema>

// In dev, drop the cached model so schema edits apply on hot reload.
if (process.env.NODE_ENV !== "production") delete mongoose.models.Complaint

export const Complaint: Model<ComplaintDoc> =
  (mongoose.models.Complaint as Model<ComplaintDoc>) || mongoose.model<ComplaintDoc>("Complaint", complaintSchema)

export type ComplaintDocument = ReturnType<(typeof Complaint)["hydrate"]>
