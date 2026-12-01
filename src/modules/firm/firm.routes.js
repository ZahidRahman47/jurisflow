import { Router } from "express";
import * as firm from "./firm.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import validate from "../../shared/middlewares/validate.js";
import { updateFirmSchema } from "./firm.validators.js";

const router = Router();

router.use(authenticate);

router.get("/", firm.getFirm);
router.patch("/", authorize("owner", "admin"), validate(updateFirmSchema), firm.updateFirm);

export default router;
