import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose"
import { UserRole } from "@/lib/constants/roles"
import { apiJsonOptions } from "@/models/json"

const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 50 },
    lastName: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(UserRole), default: UserRole.Other, required: true },
    society: { type: mongoose.Schema.Types.ObjectId, ref: "Society", index: true },
    block: { type: String, trim: true },
    houseNumber: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    // Bumped on every password change/reset to invalidate previously issued JWTs.
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    // Society admins: true when the last invitation email couldn't be sent.
    inviteEmailFailed: { type: Boolean, default: false },
    passwordReset: {
      type: {
        otpHash: String,
        expiresAt: Date,
        attempts: { type: Number, default: 0 },
        sentAt: Date,
      },
      select: false,
      default: undefined,
      _id: false,
    },
  },
  {
    timestamps: true,
    virtuals: {
      fullName: {
        get(this: { firstName: string; lastName: string }) {
          return `${this.firstName} ${this.lastName}`.trim()
        },
      },
    },
    toJSON: apiJsonOptions,
    toObject: { virtuals: true },
  }
)

// Only one super admin account may ever exist.
userSchema.index(
  { role: 1 },
  { unique: true, partialFilterExpression: { role: UserRole.SuperAdmin }, name: "single_super_admin" }
)

export type UserDoc = InferSchemaType<typeof userSchema>
export type UserVirtuals = { fullName: string }
export type UserDocument = HydratedDocument<UserDoc, UserVirtuals>
type UserModel = Model<UserDoc, object, object, UserVirtuals>

// In dev, drop the cached model so schema edits apply on hot reload.
if (process.env.NODE_ENV !== "production") delete mongoose.models.User

export const User: UserModel =
  (mongoose.models.User as UserModel) || mongoose.model<UserDoc, UserModel>("User", userSchema)

export function toPublicUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    society: user.society?.toString() ?? null,
    block: user.block ?? null,
    houseNumber: user.houseNumber ?? null,
  }
}
