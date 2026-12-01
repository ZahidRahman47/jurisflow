import mongoose from "mongoose";

export const MATTER_STATUSES = ["open", "on_hold", "closed"];
export const BILLING_TYPES = ["hourly", "flat_fee", "contingency", "pro_bono"];

const { ObjectId } = mongoose.Schema.Types;

const matterSchema = new mongoose.Schema(
  {
    firmId: {
      type: ObjectId,
      ref: "Firm",
      required: [true, "Firm is required"],
      immutable: true,
    },
    clientId: {
      type: ObjectId,
      ref: "Client",
      required: [true, "Client is required"],
      immutable: true,
    },
    matterNumber: {
      type: String,
      required: true,
      immutable: true,
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [200, "Title must be at most 200 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [5000, "Description must be at most 5000 characters"],
    },
    practiceArea: {
      type: String,
      trim: true,
      maxlength: [100, "Practice area must be at most 100 characters"],
    },
    status: {
      type: String,
      enum: {
        values: MATTER_STATUSES,
        message: `Status must be one of: ${MATTER_STATUSES.join(", ")}`,
      },
      default: "open",
    },
    billingType: {
      type: String,
      enum: {
        values: BILLING_TYPES,
        message: `Billing type must be one of: ${BILLING_TYPES.join(", ")}`,
      },
      default: "hourly",
    },
    // Default rate in cents per hour for time logged on this matter.
    hourlyRate: {
      type: Number,
      min: [0, "Hourly rate cannot be negative"],
      validate: { validator: Number.isInteger, message: "Hourly rate must be a whole number of cents" },
    },
    leadLawyerId: {
      type: ObjectId,
      ref: "User",
    },
    teamMemberIds: {
      type: [{ type: ObjectId, ref: "User" }],
      default: [],
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

matterSchema.index({ firmId: 1, matterNumber: 1 }, { unique: true });
matterSchema.index({ firmId: 1, status: 1, createdAt: -1 });
matterSchema.index({ firmId: 1, clientId: 1 });
matterSchema.index({ firmId: 1, leadLawyerId: 1 });
matterSchema.index({ firmId: 1, teamMemberIds: 1 });

const Matter = mongoose.model("Matter", matterSchema);

export default Matter;
