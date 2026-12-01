import { Router } from "express";
import * as tasks from "./tasks.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import validate from "../../shared/middlewares/validate.js";
import {
  taskIdParamsSchema,
  listTasksQuerySchema,
  createTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from "./tasks.validators.js";

const router = Router();

const validateTaskId = validate(taskIdParamsSchema, "params");

// Every firm member works on tasks; deletion rules are enforced in the service.
router.use(authenticate);

router.get("/", validate(listTasksQuerySchema, "query"), tasks.listTasks);
router.post("/", validate(createTaskSchema), tasks.createTask);

router.get("/:id", validateTaskId, tasks.getTask);
router.patch("/:id", validateTaskId, validate(updateTaskSchema), tasks.updateTask);
router.patch("/:id/status", validateTaskId, validate(updateTaskStatusSchema), tasks.updateTaskStatus);
router.delete("/:id", validateTaskId, tasks.deleteTask);

export default router;
