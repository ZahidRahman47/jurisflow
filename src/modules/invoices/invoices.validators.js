import { z } from "zod";
import { INVOICE_STATUSES } from "./invoice.model.js";
import {
  booleanQuery,
  date,
  money,
  objectId,
  paginationQuery,
  searchQuery,
} from "../../shared/validators/common.validators.js";

const notes = z
  .string({ error: "Notes must be text" })
  .trim()
  .max(5000, "Notes must be at most 5000 characters");

const taxRate = z
  .number({ error: "Tax rate must be a number" })
  .min(0, "Tax rate cannot be negative")
  .max(100, "Tax rate cannot exceed 100")
  .multipleOf(0.01, "Tax rate can have at most 2 decimal places");

const fixedItem = z.strictObject({
  description: z
    .string({ error: "Line item description is required" })
    .trim()
    .min(1, "Line item description is required")
    .max(2000, "Line item description must be at most 2000 characters"),
  quantity: z
    .number({ error: "Quantity must be a number" })
    .positive("Quantity must be greater than 0")
    .max(100_000, "Quantity is too large")
    .multipleOf(0.01, "Quantity can have at most 2 decimal places")
    .default(1),
  unitPrice: money("Unit price"),
});

const fixedItems = z.array(fixedItem, { error: "Fixed items must be a list" }).max(100, "At most 100 fixed items");

export const invoiceIdParamsSchema = z.strictObject({
  id: objectId("Invoice id"),
});

export const listInvoicesQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(INVOICE_STATUSES).optional(),
  clientId: objectId("Client id").optional(),
  matterId: objectId("Matter id").optional(),
  overdue: booleanQuery,
  search: searchQuery,
});

export const createInvoiceSchema = z
  .strictObject({
    matterId: objectId("Matter id"),
    // Pick exact entries, or omit to bill every unbilled billable entry on the matter (optionally within a date range).
    timeEntryIds: z.array(objectId("Time entry id")).max(1000, "At most 1000 time entries per invoice").optional(),
    timeFrom: date("Time from").optional(),
    timeTo: date("Time to").optional(),
    fixedItems: fixedItems.optional(),
    taxRate: taxRate.optional(),
    issueDate: date("Issue date").optional(),
    dueDate: date("Due date").optional(),
    notes: notes.optional(),
  })
  .refine((data) => !(data.timeEntryIds && (data.timeFrom || data.timeTo)), {
    message: "Use either timeEntryIds or a timeFrom/timeTo range, not both",
    path: ["timeEntryIds"],
  });

export const updateInvoiceSchema = z
  .strictObject({
    fixedItems: fixedItems.optional(),
    taxRate: taxRate.optional(),
    issueDate: date("Issue date").nullable().optional(),
    dueDate: date("Due date").nullable().optional(),
    notes: notes.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const updateInvoiceStatusSchema = z.strictObject({
  status: z.enum(["sent", "paid", "void"], {
    error: "Status must be one of: sent, paid, void",
  }),
});
