import { Router } from "express";
import * as auth from "./auth.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import validate from "../../shared/middlewares/validate.js";
import {
  loginLimiter,
  registerLimiter,
  emailLimiter,
  tokenLimiter,
  refreshLimiter,
} from "../../shared/middlewares/rateLimiters.js";
import {
  registerSchema,
  loginSchema,
  emailOnlySchema,
  tokenSchema,
  resetPasswordSchema,
  acceptInviteSchema,
  changePasswordSchema,
} from "./auth.validators.js";

const router = Router();

router.post("/register", registerLimiter, validate(registerSchema), auth.register);
router.post("/login", loginLimiter, validate(loginSchema), auth.login);
router.post("/refresh", refreshLimiter, auth.refresh);
router.post("/logout", auth.logout);
router.post("/logout-all", authenticate, auth.logoutAll);
router.get("/me", authenticate, auth.me);

router.post("/verify-email", tokenLimiter, validate(tokenSchema), auth.verifyEmail);
router.post("/resend-verification", emailLimiter, validate(emailOnlySchema), auth.resendVerification);

router.post("/forgot-password", emailLimiter, validate(emailOnlySchema), auth.forgotPassword);
router.post("/reset-password", tokenLimiter, validate(resetPasswordSchema), auth.resetPassword);
router.patch("/change-password", authenticate, validate(changePasswordSchema), auth.changePassword);

router.post("/accept-invite", tokenLimiter, validate(acceptInviteSchema), auth.acceptInvite);

export default router;
