import { Router } from "express";
import * as users from "./users.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import validate from "../../shared/middlewares/validate.js";
import { inviteLimiter } from "../../shared/middlewares/rateLimiters.js";
import {
  userIdParamsSchema,
  listUsersQuerySchema,
  inviteUserSchema,
  updateMeSchema,
  updateRoleSchema,
  updateStatusSchema,
} from "./users.validators.js";

const router = Router();

const canManageUsers = authorize("owner", "admin");
const validateUserId = validate(userIdParamsSchema, "params");

router.use(authenticate);

router.get("/", validate(listUsersQuerySchema, "query"), users.listUsers);
router.patch("/me", validate(updateMeSchema), users.updateMe);
router.post("/invite", canManageUsers, inviteLimiter, validate(inviteUserSchema), users.inviteUser);

router.get("/:id", validateUserId, users.getUser);
router.post("/:id/resend-invite", canManageUsers, inviteLimiter, validateUserId, users.resendInvite);
router.delete("/:id/invite", canManageUsers, validateUserId, users.revokeInvite);
router.patch("/:id/role", canManageUsers, validateUserId, validate(updateRoleSchema), users.updateRole);
router.patch("/:id/status", canManageUsers, validateUserId, validate(updateStatusSchema), users.updateStatus);

export default router;
