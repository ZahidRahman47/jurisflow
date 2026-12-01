import * as usersService from "./users.service.js";

export async function listUsers(req, res) {
  const result = await usersService.listUsers(req.user.firmId, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getUser(req, res) {
  const user = await usersService.getUser(req.user.firmId, req.validated.params.id);
  res.json({ success: true, data: { user } });
}

export async function updateMe(req, res) {
  const user = await usersService.updateMe(req.user, req.body);
  res.json({ success: true, data: { user } });
}

export async function inviteUser(req, res) {
  const user = await usersService.inviteUser(req.user, req.body);
  res.status(201).json({ success: true, message: "Invitation sent", data: { user } });
}

export async function resendInvite(req, res) {
  await usersService.resendInvite(req.user, req.validated.params.id);
  res.json({ success: true, message: "Invitation resent" });
}

export async function revokeInvite(req, res) {
  await usersService.revokeInvite(req.user, req.validated.params.id);
  res.status(204).end();
}

export async function updateRole(req, res) {
  const user = await usersService.updateRole(req.user, req.validated.params.id, req.body.role);
  res.json({ success: true, data: { user } });
}

export async function updateStatus(req, res) {
  const user = await usersService.updateStatus(req.user, req.validated.params.id, req.body.status);
  res.json({ success: true, data: { user } });
}
