import * as timeEntriesService from "./timeEntries.service.js";

export async function listTimeEntries(req, res) {
  const result = await timeEntriesService.listTimeEntries(req.user, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getTimeEntry(req, res) {
  const timeEntry = await timeEntriesService.getTimeEntry(req.user.firmId, req.validated.params.id);
  res.json({ success: true, data: { timeEntry } });
}

export async function createTimeEntry(req, res) {
  const timeEntry = await timeEntriesService.createTimeEntry(req.user, req.body);
  res.status(201).json({ success: true, data: { timeEntry } });
}

export async function updateTimeEntry(req, res) {
  const timeEntry = await timeEntriesService.updateTimeEntry(req.user, req.validated.params.id, req.body);
  res.json({ success: true, data: { timeEntry } });
}

export async function deleteTimeEntry(req, res) {
  await timeEntriesService.deleteTimeEntry(req.user, req.validated.params.id);
  res.json({ success: true, message: "Time entry deleted" });
}
