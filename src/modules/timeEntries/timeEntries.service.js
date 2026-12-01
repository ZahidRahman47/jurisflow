import mongoose from "mongoose";
import TimeEntry from "./timeEntry.model.js";
import { findWorkableMatter } from "../matters/matters.service.js";
import { assertActiveMembers } from "../users/users.service.js";
import AppError from "../../shared/utils/AppError.js";
import paginate from "../../shared/utils/paginate.js";

const { ObjectId } = mongoose.Types;

// Owners and admins manage everyone's time; everyone else manages only their own.
const TIME_MANAGER_ROLES = ["owner", "admin"];

const TIME_ENTRY_POPULATE = [
  { path: "matterId", select: "matterNumber title status" },
  { path: "userId", select: "firstName lastName email role" },
];

function canManageEntryOf(actor, userId) {
  return userId.toString() === actor.id || TIME_MANAGER_ROLES.includes(actor.role);
}

function assertCanSetRate(actor, rate) {
  if (rate !== undefined && actor.role === "staff") {
    throw AppError.forbidden("Staff cannot set a custom rate, the matter's rate is used");
  }
}

async function findFirmTimeEntry(firmId, entryId) {
  const entry = await TimeEntry.findOne({ _id: entryId, firmId });
  if (!entry) {
    throw AppError.notFound("Time entry not found");
  }
  return entry;
}

async function findEditableEntry(actor, entryId) {
  const entry = await findFirmTimeEntry(actor.firmId, entryId);

  if (!canManageEntryOf(actor, entry.userId)) {
    throw AppError.forbidden("You can only change your own time entries");
  }

  if (entry.invoiceId) {
    throw AppError.badRequest("This time entry is on an invoice and can no longer be changed");
  }

  return entry;
}

// Built with real ObjectIds so the same filter works for both find() and aggregate().
function buildFilter(actor, { matterId, userId, invoiceId, mine, billable, billed, from, to }) {
  const filter = { firmId: new ObjectId(actor.firmId) };

  if (matterId) filter.matterId = new ObjectId(matterId);
  if (userId) filter.userId = new ObjectId(userId);
  if (mine) filter.userId = new ObjectId(actor.id);
  if (invoiceId) filter.invoiceId = new ObjectId(invoiceId);
  if (billable !== undefined) filter.billable = billable;
  if (billed !== undefined && !invoiceId) filter.invoiceId = billed ? { $ne: null } : null;

  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = from;
    if (to) filter.date.$lte = to;
  }

  return filter;
}

async function summarize(filter) {
  const [totals] = await TimeEntry.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        totalMinutes: { $sum: "$durationMinutes" },
        billableMinutes: { $sum: { $cond: ["$billable", "$durationMinutes", 0] } },
        billableAmount: { $sum: { $cond: ["$billable", "$amount", 0] } },
        unbilledAmount: {
          $sum: { $cond: [{ $and: ["$billable", { $eq: ["$invoiceId", null] }] }, "$amount", 0] },
        },
      },
    },
    { $project: { _id: 0 } },
  ]);

  return totals ?? { totalMinutes: 0, billableMinutes: 0, billableAmount: 0, unbilledAmount: 0 };
}

export async function listTimeEntries(actor, query) {
  const filter = buildFilter(actor, query);

  const [{ items, pagination }, summary] = await Promise.all([
    paginate(TimeEntry, filter, {
      page: query.page,
      limit: query.limit,
      sort: { date: -1, createdAt: -1, _id: -1 },
      populate: TIME_ENTRY_POPULATE,
    }),
    summarize(filter),
  ]);

  return { timeEntries: items, summary, pagination };
}

export async function getTimeEntry(firmId, entryId) {
  const entry = await TimeEntry.findOne({ _id: entryId, firmId }).populate(TIME_ENTRY_POPULATE);
  if (!entry) {
    throw AppError.notFound("Time entry not found");
  }
  return entry;
}

export async function createTimeEntry(actor, input) {
  const userId = input.userId ?? actor.id;

  if (!canManageEntryOf(actor, userId)) {
    throw AppError.forbidden("Only owners and admins can log time for other people");
  }
  assertCanSetRate(actor, input.rate);

  const matter = await findWorkableMatter(actor.firmId, input.matterId);
  await assertActiveMembers(actor.firmId, [userId], "User");

  const entry = await TimeEntry.create({
    ...input,
    userId,
    rate: input.rate ?? matter.hourlyRate ?? 0,
    billable: input.billable ?? matter.billingType === "hourly",
    firmId: actor.firmId,
    createdBy: actor.id,
  });

  return getTimeEntry(actor.firmId, entry._id);
}

export async function updateTimeEntry(actor, entryId, updates) {
  assertCanSetRate(actor, updates.rate);

  const entry = await findEditableEntry(actor, entryId);
  entry.set(updates);
  await entry.validate(); // also recalculates amount

  const changes = entry.$getChanges();
  if (Object.keys(changes).length > 0) {
    // The invoiceId: null condition guards against the entry being invoiced between our read and this write.
    const { matchedCount } = await TimeEntry.updateOne(
      { _id: entry._id, firmId: actor.firmId, invoiceId: null },
      changes
    );
    if (matchedCount === 0) {
      throw AppError.conflict("This time entry was added to an invoice before it could be changed");
    }
  }

  return getTimeEntry(actor.firmId, entry._id);
}

export async function deleteTimeEntry(actor, entryId) {
  const entry = await findEditableEntry(actor, entryId);

  const { deletedCount } = await TimeEntry.deleteOne({ _id: entry._id, firmId: actor.firmId, invoiceId: null });
  if (deletedCount === 0) {
    throw AppError.conflict("This time entry was added to an invoice before it could be deleted");
  }
}
