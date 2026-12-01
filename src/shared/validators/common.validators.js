import { z } from "zod";

export const email = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .max(254, "Email must be at most 254 characters")
  .pipe(z.email("Email is invalid"));

export const password = z
  .string({ error: "Password is required" })
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

export const name = (label) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(50, `${label} must be at most 50 characters`);

export const firmName = z
  .string({ error: "Firm name is required" })
  .trim()
  .min(2, "Firm name must be at least 2 characters")
  .max(150, "Firm name must be at most 150 characters");

export const phone = z.string().trim().max(30, "Phone must be at most 30 characters");

export const objectId = (label = "Id") =>
  z.string({ error: `${label} is required` }).regex(/^[0-9a-fA-F]{24}$/, `${label} is invalid`);

export const paginationQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const searchQuery = z.string().trim().min(1).max(100).optional();

// Money is always an integer number of minor units (cents) to avoid floating point errors.
export const money = (label) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number of cents`)
    .min(0, `${label} cannot be negative`)
    .max(10_000_000_000, `${label} is too large`);

export const date = (label) =>
  z.coerce.date({ error: `${label} must be a valid date` }).refine((value) => !Number.isNaN(value.getTime()), {
    message: `${label} must be a valid date`,
  });

// Query strings are always text, so "false" must not be coerced to true.
export const booleanQuery = z
  .enum(["true", "false"], { error: "Must be true or false" })
  .transform((value) => value === "true")
  .optional();
