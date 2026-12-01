import mongoose from "mongoose";

export const CLIENT_TYPES = ["individual", "organization"];
export const CLIENT_STATUSES = ["active", "archived"];

const addressSchema = new mongoose.Schema(
  {
    street: { type: String, trim: true, maxlength: [200, "Street must be at most 200 characters"] },
    city: { type: String, trim: true, maxlength: [100, "City must be at most 100 characters"] },
    state: { type: String, trim: true, maxlength: [100, "State must be at most 100 characters"] },
    postalCode: { type: String, trim: true, maxlength: [20, "Postal code must be at most 20 characters"] },
    country: { type: String, trim: true, maxlength: [100, "Country must be at most 100 characters"] },
  },
  { _id: false }
);

const clientSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Firm",
      required: [true, "Firm is required"],
      immutable: true,
    },
    type: {
      type: String,
      enum: {
        values: CLIENT_TYPES,
        message: `Type must be one of: ${CLIENT_TYPES.join(", ")}`,
      },
      required: [true, "Client type is required"],
    },
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [150, "Name must be at most 150 characters"],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [254, "Email must be at most 254 characters"],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Email is invalid"],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, "Phone must be at most 30 characters"],
    },
    address: addressSchema,
    notes: {
      type: String,
      trim: true,
      maxlength: [5000, "Notes must be at most 5000 characters"],
    },
    status: {
      type: String,
      enum: {
        values: CLIENT_STATUSES,
        message: `Status must be one of: ${CLIENT_STATUSES.join(", ")}`,
      },
      default: "active",
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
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

clientSchema.index({ firmId: 1, status: 1, createdAt: -1 });
clientSchema.index({ firmId: 1, name: 1 });

const Client = mongoose.model("Client", clientSchema);

export default Client;
