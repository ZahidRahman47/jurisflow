import { z } from "zod";
import { email, password, name, firmName, phone } from "../../shared/validators/common.validators.js";

const token = z.string({ error: "Token is required" }).trim().min(1, "Token is required").max(200);

export const registerSchema = z.strictObject({
  firmName,
  firmEmail: email.optional(),
  firmPhone: phone.optional(),
  firstName: name("First name"),
  lastName: name("Last name"),
  email,
  password,
});

export const loginSchema = z.strictObject({
  email,
  password: z.string({ error: "Password is required" }).min(1, "Password is required").max(128),
});

export const emailOnlySchema = z.strictObject({ email });

export const tokenSchema = z.strictObject({ token });

export const resetPasswordSchema = z.strictObject({ token, password });

export const acceptInviteSchema = z.strictObject({ token, password });

export const changePasswordSchema = z
  .strictObject({
    currentPassword: z.string({ error: "Current password is required" }).min(1).max(128),
    newPassword: password,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
  });
