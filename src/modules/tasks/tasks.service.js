import Task from "./task.model.js";
import { findWorkableMatter } from "../matters/matters.service.js";
import { assertActiveMembers } from "../users/users.service.js";
import AppError from "../../shared/utils/AppError.js";
import escapeRegex from "../../shared/utils/escapeRegex.js";
import paginate from "../../shared/utils/paginate.js";
import nullsToUnset from "../../shared/utils/nullsToUnset.js";

const TASK_MANAGER_ROLES = ["owner", "admin"];

const TASK_POPULATE = [
  { path: "matterId", select: "matterNumber title status" },
  { path: "assigneeId", select: "firstName lastName email role" },
];

function toSort(sort) {
  const direction = sort.startsWith("-") ? -1 : 1;
  const field = sort.replace(/^-/, "");
  return { [field]: direction, _id: direction };
}

async function findFirmTask(firmId, taskId) {
  const task = await Task.findOne({ _id: taskId, firmId });
  if (!task) {
    throw AppError.notFound("Task not found");
  }
  return task;
}

async function assertValidLinks(firmId, { matterId, assigneeId }) {
  if (matterId) await findWorkableMatter(firmId, matterId);
  if (assigneeId) await assertActiveMembers(firmId, [assigneeId], "Assignee");
}

export async function listTasks(
  actor,
  { page, limit, status, priority, matterId, assigneeId, mine, overdue, dueFrom, dueTo, search, sort }
) {
  const filter = { firmId: actor.firmId };

  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (matterId) filter.matterId = matterId;
  if (assigneeId) filter.assigneeId = assigneeId;
  if (mine) filter.assigneeId = actor.id;

  if (dueFrom || dueTo) {
    filter.dueDate = {};
    if (dueFrom) filter.dueDate.$gte = dueFrom;
    if (dueTo) filter.dueDate.$lte = dueTo;
  }

  if (overdue) {
    filter.dueDate = { ...filter.dueDate, $lt: new Date() };
    // A done task is never overdue, so overdue=true&status=done matches nothing.
    filter.status = status === "done" ? { $in: [] } : (status ?? { $ne: "done" });
  }

  if (search) {
    filter.title = new RegExp(escapeRegex(search), "i");
  }

  const { items, pagination } = await paginate(Task, filter, {
    page,
    limit,
    sort: toSort(sort),
    populate: TASK_POPULATE,
  });
  return { tasks: items, pagination };
}

export async function getTask(firmId, taskId) {
  const task = await Task.findOne({ _id: taskId, firmId }).populate(TASK_POPULATE);
  if (!task) {
    throw AppError.notFound("Task not found");
  }
  return task;
}

export async function createTask(actor, input) {
  await assertValidLinks(actor.firmId, input);

  const task = await Task.create({
    ...input,
    firmId: actor.firmId,
    createdBy: actor.id,
  });

  return getTask(actor.firmId, task._id);
}

export async function updateTask(actor, taskId, updates) {
  const task = await findFirmTask(actor.firmId, taskId);

  const changedMatter = updates.matterId && updates.matterId !== task.matterId?.toString();
  const changedAssignee = updates.assigneeId && updates.assigneeId !== task.assigneeId?.toString();

  await assertValidLinks(actor.firmId, {
    matterId: changedMatter ? updates.matterId : null,
    assigneeId: changedAssignee ? updates.assigneeId : null,
  });

  task.set(nullsToUnset(updates));
  await task.save();

  return getTask(actor.firmId, task._id);
}

export async function updateTaskStatus(actor, taskId, status) {
  const task = await findFirmTask(actor.firmId, taskId);

  if (task.status !== status) {
    task.status = status;
    task.completedAt = status === "done" ? new Date() : null;
    await task.save();
  }

  return getTask(actor.firmId, task._id);
}

export async function deleteTask(actor, taskId) {
  const task = await findFirmTask(actor.firmId, taskId);

  const isCreator = task.createdBy.toString() === actor.id;
  if (!isCreator && !TASK_MANAGER_ROLES.includes(actor.role)) {
    throw AppError.forbidden("Only the task's creator, an owner or an admin can delete this task");
  }

  await Task.deleteOne({ _id: task._id, firmId: actor.firmId });
}
