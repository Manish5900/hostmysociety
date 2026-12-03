import mongoose, { type InferSchemaType, type Model } from "mongoose"
import { SOCIETY_STATUS } from "@/lib/constants/config"
import { DEFAULT_NO_OF_ADMIN_ALLOWED, SocietyType } from "@/lib/constants/society"
import { apiJsonOptions } from "@/models/json"

const societySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    regNumber: { type: String, trim: true, unique: true, sparse: true },
    // Apartments have floors per block; row houses/bungalows only a house count per block.
    type: { type: String, enum: Object.values(SocietyType), default: SocietyType.Apartment, required: true },
    address: {
      line1: { type: String, trim: true, required: true },
      line2: { type: String, trim: true },
      city: { type: String, trim: true, required: true },
      state: { type: String, trim: true, required: true },
      pincode: { type: String, trim: true, required: true },
    },
    totalSocietyHouses: { type: Number, required: true, min: 1 },
    blocks: {
      type: [
        {
          // Optional for row houses / bungalows.
          name: { type: String, trim: true },
          // Apartment: sum of floors[].totalHouses. Row house: entered directly.
          totalBlockHouses: { type: Number, required: true, min: 0 },
          // floorNumber 0 = ground floor. Always empty for row houses.
          floors: {
            type: [
              {
                floorNumber: { type: Number, required: true, min: 0 },
                totalHouses: { type: Number, required: true, min: 0 },
                _id: false,
              },
            ],
            default: [],
          },
          _id: false,
        },
      ],
      default: [],
    },
    contact: {
      email: { type: String, trim: true, lowercase: true },
      phone: { type: String, trim: true },
    },
    // Public self-registration link / QR (/join/<code>): residents fill in their details and
    // an Add owner / Add tenant request is created for the admin or committee to approve.
    joinLink: {
      type: {
        code: { type: String, trim: true },
        enabled: { type: Boolean, default: false },
      },
      default: undefined,
      _id: false,
    },
    // Most active admins the society may have; set per society in the database.
    adminAllowed: { type: Number, default: DEFAULT_NO_OF_ADMIN_ALLOWED, min: 1 },
    status: {
      type: String,
      enum: Object.values(SOCIETY_STATUS),
      default: SOCIETY_STATUS.INVITED,
      required: true,
      index: true,
    },
  },
  { timestamps: true, toJSON: apiJsonOptions }
)

societySchema.index({ "joinLink.code": 1 }, { unique: true, sparse: true })

export type SocietyDoc =InferSchemaType<typeof societySchema>

// In dev, drop the cached model so schema edits apply on hot reload.
if (process.env.NODE_ENV !== "production") delete mongoose.models.Society

export const Society: Model<SocietyDoc> =
  (mongoose.models.Society as Model<SocietyDoc>) || mongoose.model<SocietyDoc>("Society", societySchema)
