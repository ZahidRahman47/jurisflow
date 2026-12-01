import * as invoicesService from "./invoices.service.js";

export async function listInvoices(req, res) {
  const result = await invoicesService.listInvoices(req.user.firmId, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getInvoice(req, res) {
  const invoice = await invoicesService.getInvoice(req.user.firmId, req.validated.params.id);
  res.json({ success: true, data: { invoice } });
}

export async function createInvoice(req, res) {
  const invoice = await invoicesService.createInvoice(req.user, req.body);
  res.status(201).json({ success: true, data: { invoice } });
}

export async function updateInvoice(req, res) {
  const invoice = await invoicesService.updateInvoice(req.user, req.validated.params.id, req.body);
  res.json({ success: true, data: { invoice } });
}

export async function updateInvoiceStatus(req, res) {
  const invoice = await invoicesService.updateInvoiceStatus(req.user, req.validated.params.id, req.body.status);
  res.json({ success: true, data: { invoice } });
}

export async function deleteInvoice(req, res) {
  await invoicesService.deleteInvoice(req.user, req.validated.params.id);
  res.json({ success: true, message: "Draft invoice deleted" });
}
