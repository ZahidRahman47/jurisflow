import mongoose from "mongoose";

export const MAX_ENTRY_MINUTES = 24 * 60;

const { ObjectId } = mongoose.Schema.Types;

const isInteger = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

const timeEntrySchema = new mongoose.Schema(
  {
    firmId: {
      type: ObjectId,
      ref: "Firm",
      required: [true, "Firm is required"],
      immutable: true,
    },
    matterId: {
      type: ObjectId,
      ref: "Matter",
      required: [true, "Matter is required"],
      immutable: true,
    },
    // The person who did the work (may differ from createdBy when an admin logs time for someone).
    userId: {
      type: ObjectId,
      ref: "User",
      required: [true, "User is required"],
      immutable: true,
    },
    date: {
      type: Date,
      required: [true, "Date is required"],
    },
    durationMinutes: {
      type: Number,
      required: [true, "Duration is required"],
      min: [1, "Duration must be at least 1 minute"],
      max: [MAX_ENTRY_MINUTES, "Duration cannot exceed 24 hours"],
      validate: isInteger,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      maxlength: [2000, "Description must be at most 2000 characters"],
    },
    billable: {
      type: Boolean,
      default: true,
    },
    // Cents per hour, copied from the matter when the entry is created so later rate changes don't rewrite history.
    rate: {
      type: Number,
      required: true,
      min: [0, "Rate cannot be negative"],
      validate: isInteger,
    },
    // Cents, always derived from rate and duration.
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    // Set while the entry is on a draft, sent or paid invoice. Billed entries are locked.
    invoiceId: {
      type: ObjectId,
      ref: "Invoice",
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

export function calculateAmount(rate, durationMinutes) {
  return Math.round((rate * durationMinutes) / 60);
}

timeEntrySchema.pre("validate", function () {
  if (Number.isFinite(this.rate) && Number.isFinite(this.durationMinutes)) {
    this.amount = calculateAmount(this.rate, this.durationMinutes);
  }
});

timeEntrySchema.index({ firmId: 1, matterId: 1, invoiceId: 1, billable: 1 });
timeEntrySchema.index({ firmId: 1, userId: 1, date: -1 });
timeEntrySchema.index({ firmId: 1, date: -1 });

const TimeEntry = mongoose.model("TimeEntry", timeEntrySchema);

export default TimeEntry;
