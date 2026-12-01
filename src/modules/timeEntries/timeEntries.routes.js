import { Router } from "express";
import * as timeEntries from "./timeEntries.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import validate from "../../shared/middlewares/validate.js";
import {
  timeEntryIdParamsSchema,
  listTimeEntriesQuerySchema,
  createTimeEntrySchema,
  updateTimeEntrySchema,
} from "./timeEntries.validators.js";

const router = Router();

const validateEntryId = validate(timeEntryIdParamsSchema, "params");

// Everyone logs their own time; per-entry ownership rules are enforced in the service.
router.use(authenticate);

router.get("/", validate(listTimeEntriesQuerySchema, "query"), timeEntries.listTimeEntries);
router.post("/", validate(createTimeEntrySchema), timeEntries.createTimeEntry);

router.get("/:id", validateEntryId, timeEntries.getTimeEntry);
router.patch("/:id", validateEntryId, validate(updateTimeEntrySchema), timeEntries.updateTimeEntry);
router.delete("/:id", validateEntryId, timeEntries.deleteTimeEntry);

export default router;
