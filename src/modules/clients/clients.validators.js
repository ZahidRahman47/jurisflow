import { z } from "zod";
import { CLIENT_TYPES, CLIENT_STATUSES } from "./client.model.js";
import { email, objectId, paginationQuery, searchQuery } from "../../shared/validators/common.validators.js";

const text = (label, max) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);

const clientType = z.enum(CLIENT_TYPES, {
  error: `Type must be one of: ${CLIENT_TYPES.join(", ")}`,
});

const clientName = text("Name", 150).min(1, "Name is required");

const addressSchema = z.strictObject({
  street: text("Street", 200).optional(),
  city: text("City", 100).optional(),
  state: text("State", 100).optional(),
  postalCode: text("Postal code", 20).optional(),
  country: text("Country", 100).optional(),
});

export const clientIdParamsSchema = z.strictObject({
  id: objectId("Client id"),
});

export const listClientsQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(CLIENT_STATUSES).default("active"),
  type: clientType.optional(),
  search: searchQuery,
});

export const createClientSchema = z.strictObject({
  type: clientType,
  name: clientName,
  email: email.optional(),
  phone: text("Phone", 30).optional(),
  address: addressSchema.optional(),
  notes: text("Notes", 5000).optional(),
});

export const updateClientSchema = z
  .strictObject({
    type: clientType.optional(),
    name: clientName.optional(),
    email: email.nullable().optional(),
    phone: text("Phone", 30).nullable().optional(),
    address: addressSchema.nullable().optional(),
    notes: text("Notes", 5000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const updateClientStatusSchema = z.strictObject({
  status: z.enum(CLIENT_STATUSES, {
    error: `Status must be one of: ${CLIENT_STATUSES.join(", ")}`,
  }),
});
