import Client from "./client.model.js";
import AppError from "../../shared/utils/AppError.js";
import escapeRegex from "../../shared/utils/escapeRegex.js";
import paginate from "../../shared/utils/paginate.js";
import nullsToUnset from "../../shared/utils/nullsToUnset.js";
import { hasActiveMatters } from "../matters/matters.service.js";

async function findFirmClient(firmId, clientId) {
  const client = await Client.findOne({ _id: clientId, firmId });
  if (!client) {
    throw AppError.notFound("Client not found");
  }
  return client;
}

export async function listClients(firmId, { page, limit, status, type, search }) {
  const filter = { firmId, status };

  if (type) filter.type = type;

  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  }

  const { items, pagination } = await paginate(Client, filter, { page, limit });
  return { clients: items, pagination };
}

export async function getClient(firmId, clientId) {
  return findFirmClient(firmId, clientId);
}

export async function createClient(actor, input) {
  return Client.create({
    ...input,
    firmId: actor.firmId,
    createdBy: actor.id,
  });
}

export async function updateClient(actor, clientId, updates) {
  const client = await findFirmClient(actor.firmId, clientId);

  if (client.status === "archived") {
    throw AppError.badRequest("Archived clients cannot be edited, restore the client first");
  }

  client.set(nullsToUnset(updates));
  await client.save();

  return client;
}

export async function updateClientStatus(actor, clientId, status) {
  const client = await findFirmClient(actor.firmId, clientId);

  if (status === "archived" && (await hasActiveMatters(actor.firmId, client._id))) {
    throw AppError.badRequest("This client still has open matters, close them before archiving the client");
  }

  if (client.status !== status) {
    client.status = status;
    client.archivedAt = status === "archived" ? new Date() : null;
    await client.save();
  }

  return client;
}
