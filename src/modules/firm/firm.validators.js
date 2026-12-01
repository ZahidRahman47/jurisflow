import { z } from "zod";
import { email, firmName, phone } from "../../shared/validators/common.validators.js";

export const updateFirmSchema = z
  .strictObject({
    name: firmName.optional(),
    email: email.optional(),
    phone: phone.nullable().optional(),
    currency: z
      .string({ error: "Currency must be text" })
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO 4217 code")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });
