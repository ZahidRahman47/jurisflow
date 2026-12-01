import mongoose from "mongoose";

export const FIRM_STATUSES = ["active", "suspended"];

const firmSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Firm name is required"],
      trim: true,
      minlength: [2, "Firm name must be at least 2 characters"],
      maxlength: [150, "Firm name must be at most 150 characters"],
    },
    email: {
      type: String,
      required: [true, "Firm email is required"],
      trim: true,
      lowercase: true,
      maxlength: [254, "Firm email must be at most 254 characters"],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Firm email is invalid"],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, "Phone must be at most 30 characters"],
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      match: [/^[A-Z]{3}$/, "Currency must be a 3-letter ISO 4217 code"],
      default: "USD",
    },
    status: {
      type: String,
      enum: {
        values: FIRM_STATUSES,
        message: `Status must be one of: ${FIRM_STATUSES.join(", ")}`,
      },
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

const Firm = mongoose.model("Firm", firmSchema);

export default Firm;
