import { z } from "zod";
import { MAX_ENTRY_MINUTES } from "./timeEntry.model.js";
import {
  booleanQuery,
  date,
  money,
  objectId,
  paginationQuery,
} from "../../shared/validators/common.validators.js";

const description = z
  .string({ error: "Description is required" })
  .trim()
  .min(1, "Description is required")
  .max(2000, "Description must be at most 2000 characters");

const durationMinutes = z
  .number({ error: "Duration must be a number of minutes" })
  .int("Duration must be a whole number of minutes")
  .min(1, "Duration must be at least 1 minute")
  .max(MAX_ENTRY_MINUTES, "Duration cannot exceed 24 hours");

const billable = z.boolean({ error: "Billable must be true or false" });

export const timeEntryIdParamsSchema = z.strictObject({
  id: objectId("Time entry id"),
});

export const listTimeEntriesQuerySchema = z.object({
  ...paginationQuery,
  matterId: objectId("Matter id").optional(),
  userId: objectId("User id").optional(),
  invoiceId: objectId("Invoice id").optional(),
  mine: booleanQuery,
  billable: booleanQuery,
  billed: booleanQuery,
  from: date("From").optional(),
  to: date("To").optional(),
});

export const createTimeEntrySchema = z.strictObject({
  matterId: objectId("Matter id"),
  userId: objectId("User id").optional(),
  date: date("Date"),
  durationMinutes,
  description,
  billable: billable.optional(),
  rate: money("Rate").optional(),
});

export const updateTimeEntrySchema = z
  .strictObject({
    date: date("Date").optional(),
    durationMinutes: durationMinutes.optional(),
    description: description.optional(),
    billable: billable.optional(),
    rate: money("Rate").optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });
