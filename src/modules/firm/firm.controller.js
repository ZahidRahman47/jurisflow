import * as firmService from "./firm.service.js";

export async function getFirm(req, res) {
  const result = await firmService.getFirm(req.user.firmId);
  res.json({ success: true, data: result });
}

export async function updateFirm(req, res) {
  const firm = await firmService.updateFirm(req.user.firmId, req.body);
  res.json({ success: true, data: { firm } });
}
