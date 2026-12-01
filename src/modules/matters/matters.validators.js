import { z } from "zod";
import { MATTER_STATUSES, BILLING_TYPES } from "./matter.model.js";
import {
  booleanQuery,
  date,
  money,
  objectId,
  paginationQuery,
  searchQuery,
} from "../../shared/validators/common.validators.js";

const text = (label, max) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);

const title = text("Title", 200).min(1, "Title is required");

const billingType = z.enum(BILLING_TYPES, {
  error: `Billing type must be one of: ${BILLING_TYPES.join(", ")}`,
});

const teamMemberIds = z
  .array(objectId("Team member id"), { error: "Team members must be a list of user ids" })
  .max(50, "A matter can have at most 50 team members");

export const matterIdParamsSchema = z.strictObject({
  id: objectId("Matter id"),
});

export const listMattersQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(MATTER_STATUSES).optional(),
  clientId: objectId("Client id").optional(),
  leadLawyerId: objectId("Lead lawyer id").optional(),
  billingType: billingType.optional(),
  mine: booleanQuery,
  search: searchQuery,
});

export const createMatterSchema = z.strictObject({
  clientId: objectId("Client id"),
  title,
  description: text("Description", 5000).optional(),
  practiceArea: text("Practice area", 100).optional(),
  billingType: billingType.optional(),
  hourlyRate: money("Hourly rate").optional(),
  leadLawyerId: objectId("Lead lawyer id").optional(),
  teamMemberIds: teamMemberIds.optional(),
  openedAt: date("Opened date").optional(),
});

export const updateMatterSchema = z
  .strictObject({
    title: title.optional(),
    description: text("Description", 5000).nullable().optional(),
    practiceArea: text("Practice area", 100).nullable().optional(),
    billingType: billingType.optional(),
    hourlyRate: money("Hourly rate").nullable().optional(),
    leadLawyerId: objectId("Lead lawyer id").nullable().optional(),
    teamMemberIds: teamMemberIds.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const updateMatterStatusSchema = z.strictObject({
  status: z.enum(MATTER_STATUSES, {
    error: `Status must be one of: ${MATTER_STATUSES.join(", ")}`,
  }),
});
