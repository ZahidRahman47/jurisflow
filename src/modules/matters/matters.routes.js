import { Router } from "express";
import * as matters from "./matters.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import validate from "../../shared/middlewares/validate.js";
import {
  matterIdParamsSchema,
  listMattersQuerySchema,
  createMatterSchema,
  updateMatterSchema,
  updateMatterStatusSchema,
} from "./matters.validators.js";

const router = Router();

const canManageMatters = authorize("owner", "admin", "lawyer");
const validateMatterId = validate(matterIdParamsSchema, "params");

router.use(authenticate);

router.get("/", validate(listMattersQuerySchema, "query"), matters.listMatters);
router.post("/", canManageMatters, validate(createMatterSchema), matters.createMatter);

router.get("/:id", validateMatterId, matters.getMatter);
router.patch("/:id", canManageMatters, validateMatterId, validate(updateMatterSchema), matters.updateMatter);
router.patch(
  "/:id/status",
  canManageMatters,
  validateMatterId,
  validate(updateMatterStatusSchema),
  matters.updateMatterStatus
);

export default router;
