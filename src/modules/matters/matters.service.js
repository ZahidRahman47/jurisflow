import Matter from "./matter.model.js";
import Client from "../clients/client.model.js";
import User from "../users/user.model.js";
import { assertActiveMembers } from "../users/users.service.js";
import AppError from "../../shared/utils/AppError.js";
import escapeRegex from "../../shared/utils/escapeRegex.js";
import paginate from "../../shared/utils/paginate.js";
import nullsToUnset from "../../shared/utils/nullsToUnset.js";
import nextSequence from "../../shared/utils/nextSequence.js";
import formatSequence from "../../shared/utils/formatSequence.js";

const LEAD_LAWYER_ROLES = ["owner", "admin", "lawyer"];
const PERSON_FIELDS = "firstName lastName email role";

const MATTER_POPULATE = [
  { path: "clientId", select: "name type email status" },
  { path: "leadLawyerId", select: PERSON_FIELDS },
  { path: "teamMemberIds", select: PERSON_FIELDS },
];

export async function findFirmMatter(firmId, matterId) {
  const matter = await Matter.findOne({ _id: matterId, firmId });
  if (!matter) {
    throw AppError.notFound("Matter not found");
  }
  return matter;
}

// Closed matters are read-only history: no new tasks or time can be added to them.
export async function findWorkableMatter(firmId, matterId) {
  const matter = await findFirmMatter(firmId, matterId);
  if (matter.status === "closed") {
    throw AppError.badRequest("This matter is closed, reopen it first");
  }
  return matter;
}

async function assertValidLeadLawyer(firmId, userId) {
  const isEligible = await User.exists({
    _id: userId,
    firmId,
    status: "active",
    role: { $in: LEAD_LAWYER_ROLES },
  });

  if (!isEligible) {
    throw AppError.badRequest("Lead lawyer must be an active owner, admin or lawyer in your firm");
  }
}

export async function listMatters(actor, { page, limit, status, clientId, leadLawyerId, billingType, mine, search }) {
  const filter = { firmId: actor.firmId };

  if (status) filter.status = status;
  if (clientId) filter.clientId = clientId;
  if (leadLawyerId) filter.leadLawyerId = leadLawyerId;
  if (billingType) filter.billingType = billingType;

  const conditions = [];

  if (mine) {
    conditions.push({ $or: [{ leadLawyerId: actor.id }, { teamMemberIds: actor.id }] });
  }

  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    conditions.push({ $or: [{ title: pattern }, { matterNumber: pattern }, { practiceArea: pattern }] });
  }

  if (conditions.length > 0) filter.$and = conditions;

  const { items, pagination } = await paginate(Matter, filter, {
    page,
    limit,
    populate: MATTER_POPULATE,
  });
  return { matters: items, pagination };
}

export async function getMatter(firmId, matterId) {
  const matter = await Matter.findOne({ _id: matterId, firmId }).populate(MATTER_POPULATE);
  if (!matter) {
    throw AppError.notFound("Matter not found");
  }
  return matter;
}

export async function createMatter(actor, input) {
  const client = await Client.findOne({ _id: input.clientId, firmId: actor.firmId }).select("status").lean();
  if (!client) {
    throw AppError.badRequest("Client not found");
  }
  if (client.status !== "active") {
    throw AppError.badRequest("Matters cannot be opened for an archived client, restore the client first");
  }

  const leadLawyerId = input.leadLawyerId ?? actor.id;
  await assertValidLeadLawyer(actor.firmId, leadLawyerId);
  await assertActiveMembers(actor.firmId, input.teamMemberIds ?? [], "Every team member");

  const openedAt = input.openedAt ?? new Date();
  const year = openedAt.getUTCFullYear();
  const seq = await nextSequence(actor.firmId, `matter-${year}`);

  const matter = await Matter.create({
    ...input,
    teamMemberIds: [...new Set(input.teamMemberIds ?? [])],
    leadLawyerId,
    openedAt,
    matterNumber: formatSequence("M", year, seq),
    firmId: actor.firmId,
    createdBy: actor.id,
  });

  return getMatter(actor.firmId, matter._id);
}

export async function updateMatter(actor, matterId, updates) {
  const matter = await findWorkableMatter(actor.firmId, matterId);

  if (updates.leadLawyerId) {
    await assertValidLeadLawyer(actor.firmId, updates.leadLawyerId);
  }

  if (updates.teamMemberIds) {
    // People already on the team may since have been disabled; only newly added members are checked.
    const current = new Set(matter.teamMemberIds.map(String));
    const added = updates.teamMemberIds.filter((id) => !current.has(id));
    await assertActiveMembers(actor.firmId, added, "Every team member");
    updates.teamMemberIds = [...new Set(updates.teamMemberIds)];
  }

  matter.set(nullsToUnset(updates));
  await matter.save();

  return getMatter(actor.firmId, matter._id);
}

export async function updateMatterStatus(actor, matterId, status) {
  const matter = await findFirmMatter(actor.firmId, matterId);

  if (matter.status !== status) {
    matter.status = status;
    matter.closedAt = status === "closed" ? new Date() : null;
    await matter.save();
  }

  return getMatter(actor.firmId, matter._id);
}

export async function hasActiveMatters(firmId, clientId) {
  return Boolean(await Matter.exists({ firmId, clientId, status: { $ne: "closed" } }));
}
