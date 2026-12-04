import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose"
import { OCCUPANCY, type Occupancy } from "@/lib/constants/requests"
import type { MemberHouse } from "@/lib/houses"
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
    // Verified houses. An owner may own several and a tenant may rent several; each is added,
    // changed or removed through an approved request. `block` is unset for societies without named blocks.
    houses: {
      type: [
        {
          block: { type: String, trim: true },
          houseNumber: { type: String, trim: true, required: true },
          // Owners: who lives in this house (see OCCUPANCY). Changed through an approved request.
          occupancy: { type: String, enum: Object.values(OCCUPANCY) },
          // Tenants: the day they rent this house from (set when invited with an occupancy change to Rented).
          rentedFrom: { type: Date },
          _id: false,
        },
      ],
      default: [],
    },
    // Owners: houses handed to a new owner through an approved Change owner request, kept on the profile
    // (read-only, shown as "Sold out") while they still own other houses here.
    soldHouses: {
      type: [
        {
          block: { type: String, trim: true },
          houseNumber: { type: String, trim: true, required: true },
          soldAt: { type: Date, required: true },
          // Name of the new owner, copied at that moment.
          soldTo: { type: String, trim: true },
          // The day ownership was legally transferred (from the Change owner request).
          transferredOn: { type: Date },
          _id: false,
        },
      ],
      default: [],
    },
    isActive: { type: Boolean, default: true },
    // Bumped on every password change/reset to invalidate previously issued JWTs.
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    // Who invited this account from the Members page (unset for sign-ups and admins).
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    // Society admins and invited members: true when the last invitation email couldn't be sent.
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

/** Plain copies of a user's houses (safe to send to the client). */
export function toMemberHouses(
  houses:
    | readonly { block?: string | null; houseNumber: string; occupancy?: string | null; rentedFrom?: Date | null }[]
    | null
    | undefined
): MemberHouse[] {
  return (houses ?? []).map((house) => ({
    block: house.block || null,
    houseNumber: house.houseNumber,
    occupancy: (house.occupancy as Occupancy | undefined) ?? null,
    rentedFrom: house.rentedFrom?.toISOString() ?? null,
  }))
}

export function toPublicUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    society: user.society?.toString() ?? null,
    houses: toMemberHouses(user.houses),
  }
}
