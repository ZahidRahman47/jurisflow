import mongoose from "mongoose";
import Invoice from "./invoice.model.js";
import Firm from "../firm/firm.model.js";
import TimeEntry from "../timeEntries/timeEntry.model.js";
import { findFirmMatter } from "../matters/matters.service.js";
import AppError from "../../shared/utils/AppError.js";
import escapeRegex from "../../shared/utils/escapeRegex.js";
import paginate from "../../shared/utils/paginate.js";
import nullsToUnset from "../../shared/utils/nullsToUnset.js";
import nextSequence from "../../shared/utils/nextSequence.js";
import formatSequence from "../../shared/utils/formatSequence.js";

const DEFAULT_PAYMENT_TERMS_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

const ALLOWED_TRANSITIONS = {
  draft: ["sent"],
  sent: ["paid", "void"],
  paid: [],
  void: [],
};

const INVOICE_POPULATE = [
  { path: "clientId", select: "name type email address" },
  { path: "matterId", select: "matterNumber title" },
];

function runInTransaction(work) {
  return mongoose.connection.transaction(work);
}

async function findFirmInvoice(firmId, invoiceId, { session } = {}) {
  const invoice = await Invoice.findOne({ _id: invoiceId, firmId }).session(session ?? null);
  if (!invoice) {
    throw AppError.notFound("Invoice not found");
  }
  return invoice;
}

function assertDraft(invoice) {
  if (invoice.status !== "draft") {
    throw AppError.badRequest("Only draft invoices can be changed");
  }
}

function assertDueAfterIssue({ issueDate, dueDate }) {
  if (issueDate && dueDate && dueDate < issueDate) {
    throw AppError.badRequest("Due date cannot be before the issue date");
  }
}

function toTimeLineItem(entry) {
  return {
    kind: "time",
    description: entry.description,
    quantity: Math.round((entry.durationMinutes / 60) * 100) / 100,
    unitPrice: entry.rate,
    amount: entry.amount,
    timeEntryId: entry._id,
  };
}

function toFixedLineItem(item) {
  return { kind: "fixed", ...item };
}

function releaseTimeEntries(firmId, invoiceId, session) {
  return TimeEntry.updateMany({ firmId, invoiceId }, { invoiceId: null }, { session });
}

export async function listInvoices(firmId, { page, limit, status, clientId, matterId, overdue, search }) {
  const filter = { firmId };

  if (status) filter.status = status;
  if (clientId) filter.clientId = clientId;
  if (matterId) filter.matterId = matterId;

  if (overdue) {
    // Only sent invoices can be overdue: drafts aren't due yet, paid/void ones are settled.
    filter.status = !status || status === "sent" ? "sent" : { $in: [] };
    filter.dueDate = { $lt: new Date() };
  }

  if (search) {
    filter.invoiceNumber = new RegExp(escapeRegex(search), "i");
  }

  const { items, pagination } = await paginate(Invoice, filter, {
    page,
    limit,
    select: "-__v -lineItems",
    populate: INVOICE_POPULATE,
  });
  return { invoices: items, pagination };
}

export async function getInvoice(firmId, invoiceId) {
  const invoice = await Invoice.findOne({ _id: invoiceId, firmId }).populate(INVOICE_POPULATE);
  if (!invoice) {
    throw AppError.notFound("Invoice not found");
  }
  return invoice;
}

export async function createInvoice(actor, input) {
  assertDueAfterIssue(input);

  const [matter, firm] = await Promise.all([
    findFirmMatter(actor.firmId, input.matterId),
    Firm.findById(actor.firmId).select("currency").lean(),
  ]);

  const invoiceId = new mongoose.Types.ObjectId();

  await runInTransaction(async (session) => {
    const entryFilter = { firmId: actor.firmId, matterId: matter._id, billable: true, invoiceId: null };
    const requestedIds = input.timeEntryIds && [...new Set(input.timeEntryIds)];

    if (requestedIds) {
      entryFilter._id = { $in: requestedIds };
    } else if (input.timeFrom || input.timeTo) {
      entryFilter.date = {};
      if (input.timeFrom) entryFilter.date.$gte = input.timeFrom;
      if (input.timeTo) entryFilter.date.$lte = input.timeTo;
    }

    const entries = await TimeEntry.find(entryFilter).sort({ date: 1, createdAt: 1 }).session(session).lean();

    if (requestedIds && entries.length !== requestedIds.length) {
      throw AppError.badRequest(
        "Some time entries could not be invoiced: they must belong to this matter, be billable and not already be on an invoice"
      );
    }

    const lineItems = [...entries.map(toTimeLineItem), ...(input.fixedItems ?? []).map(toFixedLineItem)];

    if (lineItems.length === 0) {
      throw AppError.badRequest("There is nothing to invoice: no unbilled billable time was found and no fixed items were given");
    }

    if (entries.length > 0) {
      const { modifiedCount } = await TimeEntry.updateMany(
        { _id: { $in: entries.map((entry) => entry._id) }, invoiceId: null },
        { invoiceId },
        { session }
      );
      if (modifiedCount !== entries.length) {
        throw AppError.conflict("Some of these time entries were just added to another invoice, please try again");
      }
    }

    await Invoice.create(
      [
        {
          _id: invoiceId,
          firmId: actor.firmId,
          clientId: matter.clientId,
          matterId: matter._id,
          currency: firm.currency ?? "USD",
          lineItems,
          taxRate: input.taxRate,
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          notes: input.notes,
          createdBy: actor.id,
        },
      ],
      { session }
    );
  });

  return getInvoice(actor.firmId, invoiceId);
}

export async function updateInvoice(actor, invoiceId, updates) {
  const invoice = await findFirmInvoice(actor.firmId, invoiceId);
  assertDraft(invoice);

  const { fixedItems, ...fields } = updates;

  if (fixedItems) {
    const timeItems = invoice.lineItems.filter((item) => item.kind === "time");
    invoice.lineItems = [...timeItems, ...fixedItems.map(toFixedLineItem)];
  }

  invoice.set(nullsToUnset(fields));
  assertDueAfterIssue(invoice);
  await invoice.validate(); // also recalculates totals

  const changes = invoice.$getChanges();
  if (Object.keys(changes).length > 0) {
    // The status condition guards against the draft being sent or deleted between our read and this write.
    const { matchedCount } = await Invoice.updateOne(
      { _id: invoice._id, firmId: actor.firmId, status: "draft" },
      changes
    );
    if (matchedCount === 0) {
      throw AppError.conflict("This invoice was changed by someone else, please reload it");
    }
  }

  return getInvoice(actor.firmId, invoice._id);
}

export async function updateInvoiceStatus(actor, invoiceId, status) {
  await runInTransaction(async (session) => {
    const invoice = await findFirmInvoice(actor.firmId, invoiceId, { session });

    if (invoice.status === status) return;

    if (!ALLOWED_TRANSITIONS[invoice.status].includes(status)) {
      throw AppError.badRequest(`A ${invoice.status} invoice cannot be marked as ${status}`);
    }

    const now = new Date();
    const changes = { status };

    if (status === "sent") {
      const issueDate = invoice.issueDate ?? now;
      const dueDate = invoice.dueDate ?? new Date(issueDate.getTime() + DEFAULT_PAYMENT_TERMS_DAYS * DAY);
      assertDueAfterIssue({ issueDate, dueDate });

      const year = issueDate.getUTCFullYear();
      const seq = await nextSequence(actor.firmId, `invoice-${year}`, { session });

      Object.assign(changes, { issueDate, dueDate, sentAt: now, invoiceNumber: formatSequence("INV", year, seq) });
    }

    if (status === "paid") changes.paidAt = now;

    if (status === "void") {
      changes.voidedAt = now;
      // Voiding gives the time back so it can be billed again on a corrected invoice.
      await releaseTimeEntries(actor.firmId, invoice._id, session);
    }

    const { matchedCount } = await Invoice.updateOne(
      { _id: invoice._id, firmId: actor.firmId, status: invoice.status },
      changes,
      { session }
    );
    if (matchedCount === 0) {
      throw AppError.conflict("This invoice was changed by someone else, please reload it");
    }
  });

  return getInvoice(actor.firmId, invoiceId);
}

export async function deleteInvoice(actor, invoiceId) {
  await runInTransaction(async (session) => {
    const invoice = await findFirmInvoice(actor.firmId, invoiceId, { session });

    if (invoice.status !== "draft") {
      throw AppError.badRequest("Only draft invoices can be deleted, void a sent invoice instead");
    }

    const { deletedCount } = await Invoice.deleteOne(
      { _id: invoice._id, firmId: actor.firmId, status: "draft" },
      { session }
    );
    if (deletedCount === 0) {
      throw AppError.conflict("This invoice was sent before it could be deleted");
    }

    await releaseTimeEntries(actor.firmId, invoice._id, session);
  });
}
