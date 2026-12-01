import { z } from "zod";
import { USER_ROLES, USER_STATUSES } from "./user.model.js";
import { email, name, objectId, paginationQuery, searchQuery } from "../../shared/validators/common.validators.js";

export const ASSIGNABLE_ROLES = USER_ROLES.filter((role) => role !== "owner");

const assignableRole = z.enum(ASSIGNABLE_ROLES, {
  error: `Role must be one of: ${ASSIGNABLE_ROLES.join(", ")}`,
});

export const userIdParamsSchema = z.strictObject({
  id: objectId("User id"),
});

export const listUsersQuerySchema = z.object({
  ...paginationQuery,
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  search: searchQuery,
});

export const inviteUserSchema = z.strictObject({
  firstName: name("First name"),
  lastName: name("Last name"),
  email,
  role: assignableRole,
});

export const updateMeSchema = z
  .strictObject({
    firstName: name("First name").optional(),
    lastName: name("Last name").optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const updateRoleSchema = z.strictObject({
  role: assignableRole,
});

export const updateStatusSchema = z.strictObject({
  status: z.enum(["active", "disabled"], { error: "Status must be either active or disabled" }),
});
