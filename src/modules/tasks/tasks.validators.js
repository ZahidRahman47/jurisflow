import { z } from "zod";
import { TASK_STATUSES, TASK_PRIORITIES } from "./task.model.js";
import {
  booleanQuery,
  date,
  objectId,
  paginationQuery,
  searchQuery,
} from "../../shared/validators/common.validators.js";

const text = (label, max) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);

const title = text("Title", 200).min(1, "Title is required");

const priority = z.enum(TASK_PRIORITIES, {
  error: `Priority must be one of: ${TASK_PRIORITIES.join(", ")}`,
});

const status = z.enum(TASK_STATUSES, {
  error: `Status must be one of: ${TASK_STATUSES.join(", ")}`,
});

export const TASK_SORTS = ["dueDate", "-dueDate", "createdAt", "-createdAt"];

export const taskIdParamsSchema = z.strictObject({
  id: objectId("Task id"),
});

export const listTasksQuerySchema = z.object({
  ...paginationQuery,
  status: status.optional(),
  priority: priority.optional(),
  matterId: objectId("Matter id").optional(),
  assigneeId: objectId("Assignee id").optional(),
  mine: booleanQuery,
  overdue: booleanQuery,
  dueFrom: date("Due from").optional(),
  dueTo: date("Due to").optional(),
  search: searchQuery,
  sort: z.enum(TASK_SORTS, { error: `Sort must be one of: ${TASK_SORTS.join(", ")}` }).default("-createdAt"),
});

export const createTaskSchema = z.strictObject({
  title,
  description: text("Description", 5000).optional(),
  matterId: objectId("Matter id").optional(),
  assigneeId: objectId("Assignee id").optional(),
  dueDate: date("Due date").optional(),
  priority: priority.optional(),
});

export const updateTaskSchema = z
  .strictObject({
    title: title.optional(),
    description: text("Description", 5000).nullable().optional(),
    matterId: objectId("Matter id").nullable().optional(),
    assigneeId: objectId("Assignee id").nullable().optional(),
    dueDate: date("Due date").nullable().optional(),
    priority: priority.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const updateTaskStatusSchema = z.strictObject({ status });
