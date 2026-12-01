import * as tasksService from "./tasks.service.js";

export async function listTasks(req, res) {
  const result = await tasksService.listTasks(req.user, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getTask(req, res) {
  const task = await tasksService.getTask(req.user.firmId, req.validated.params.id);
  res.json({ success: true, data: { task } });
}

export async function createTask(req, res) {
  const task = await tasksService.createTask(req.user, req.body);
  res.status(201).json({ success: true, data: { task } });
}

export async function updateTask(req, res) {
  const task = await tasksService.updateTask(req.user, req.validated.params.id, req.body);
  res.json({ success: true, data: { task } });
}

export async function updateTaskStatus(req, res) {
  const task = await tasksService.updateTaskStatus(req.user, req.validated.params.id, req.body.status);
  res.json({ success: true, data: { task } });
}

export async function deleteTask(req, res) {
  await tasksService.deleteTask(req.user, req.validated.params.id);
  res.json({ success: true, message: "Task deleted" });
}
