import * as clientsService from "./clients.service.js";

export async function listClients(req, res) {
  const result = await clientsService.listClients(req.user.firmId, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getClient(req, res) {
  const client = await clientsService.getClient(req.user.firmId, req.validated.params.id);
  res.json({ success: true, data: { client } });
}

export async function createClient(req, res) {
  const client = await clientsService.createClient(req.user, req.body);
  res.status(201).json({ success: true, data: { client } });
}

export async function updateClient(req, res) {
  const client = await clientsService.updateClient(req.user, req.validated.params.id, req.body);
  res.json({ success: true, data: { client } });
}

export async function updateClientStatus(req, res) {
  const client = await clientsService.updateClientStatus(
    req.user,
    req.validated.params.id,
    req.body.status
  );
  res.json({ success: true, data: { client } });
}
