import * as mattersService from "./matters.service.js";

export async function listMatters(req, res) {
  const result = await mattersService.listMatters(req.user, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getMatter(req, res) {
  const matter = await mattersService.getMatter(req.user.firmId, req.validated.params.id);
  res.json({ success: true, data: { matter } });
}

export async function createMatter(req, res) {
  const matter = await mattersService.createMatter(req.user, req.body);
  res.status(201).json({ success: true, data: { matter } });
}

export async function updateMatter(req, res) {
  const matter = await mattersService.updateMatter(req.user, req.validated.params.id, req.body);
  res.json({ success: true, data: { matter } });
}

export async function updateMatterStatus(req, res) {
  const matter = await mattersService.updateMatterStatus(req.user, req.validated.params.id, req.body.status);
  res.json({ success: true, data: { matter } });
}
