import mongoose from "mongoose";

export const INVOICE_STATUSES = ["draft", "sent", "paid", "void"];
export const LINE_ITEM_KINDS = ["time", "fixed"];

const { ObjectId } = mongoose.Schema.Types;

const cents = (label) => ({
  type: Number,
  required: true,
  min: [0, `${label} cannot be negative`],
  validate: { validator: Number.isInteger, message: `${label} must be a whole number of cents` },
});

const lineItemSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: LINE_ITEM_KINDS,
      required: true,
    },
    description: {
      type: String,
      required: [true, "Line item description is required"],
      trim: true,
      maxlength: [2000, "Line item description must be at most 2000 characters"],
    },
    // Hours for time items, units for fixed items.
    quantity: {
      type: Number,
      required: true,
      min: [0, "Quantity cannot be negative"],
    },
    unitPrice: cents("Unit price"),
    amount: cents("Amount"),
    timeEntryId: {
      type: ObjectId,
      ref: "TimeEntry",
    },
  },
  { _id: true }
);

const invoiceSchema = new mongoose.Schema(
  {
    firmId: {
      type: ObjectId,
      ref: "Firm",
      required: [true, "Firm is required"],
      immutable: true,
    },
    // Assigned when the invoice is sent, so deleted drafts never leave gaps in the numbering.
    invoiceNumber: {
      type: String,
      default: null,
    },
    clientId: {
      type: ObjectId,
      ref: "Client",
      required: true,
      immutable: true,
    },
    matterId: {
      type: ObjectId,
      ref: "Matter",
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: {
        values: INVOICE_STATUSES,
        message: `Status must be one of: ${INVOICE_STATUSES.join(", ")}`,
      },
      default: "draft",
    },
    currency: {
      type: String,
      required: true,
      immutable: true,
    },
    issueDate: { type: Date },
    dueDate: { type: Date },
    lineItems: {
      type: [lineItemSchema],
      validate: {
        validator: (items) => items.length > 0,
        message: "An invoice needs at least one line item",
      },
    },
    // Percentage, e.g. 7.5 means 7.5%.
    taxRate: {
      type: Number,
      default: 0,
      min: [0, "Tax rate cannot be negative"],
      max: [100, "Tax rate cannot exceed 100"],
    },
    subtotal: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    notes: {
      type: String,
      trim: true,
      maxlength: [5000, "Notes must be at most 5000 characters"],
    },
    sentAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    voidedAt: { type: Date, default: null },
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

// Time lines keep the amount calculated on their time entry; fixed lines are quantity x unit price.
invoiceSchema.pre("validate", function () {
  for (const item of this.lineItems) {
    if (item.kind === "fixed") {
      item.amount = Math.round(item.quantity * item.unitPrice);
    }
  }

  this.subtotal = this.lineItems.reduce((sum, item) => sum + item.amount, 0);
  this.taxAmount = Math.round((this.subtotal * this.taxRate) / 100);
  this.total = this.subtotal + this.taxAmount;
});

invoiceSchema.index(
  { firmId: 1, invoiceNumber: 1 },
  { unique: true, partialFilterExpression: { invoiceNumber: { $type: "string" } } }
);
invoiceSchema.index({ firmId: 1, status: 1, createdAt: -1 });
invoiceSchema.index({ firmId: 1, clientId: 1 });
invoiceSchema.index({ firmId: 1, matterId: 1 });

const Invoice = mongoose.model("Invoice", invoiceSchema);

export default Invoice;
