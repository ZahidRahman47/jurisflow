import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestApp, as, expectStatus, registerFirm, addMember, createMatter } from "./helpers/testApp.js";

describe("time entries and invoices", () => {
  let api, stop, owner, lawyer, staff, otherFirmOwner;

  before(async () => {
    ({ api, stop } = await startTestApp());
    owner = await registerFirm(api);
    lawyer = await addMember(api, owner, "lawyer");
    staff = await addMember(api, owner, "staff");
    otherFirmOwner = await registerFirm(api);
  });

  after(() => stop());

  async function logTime(actor, matter, body = {}) {
    const res = await as(api, actor)
      .post("/api/time-entries")
      .send({ matterId: matter._id, date: "2026-11-02", durationMinutes: 90, description: "Research", ...body });
    return expectStatus(res, 201).data.timeEntry;
  }

  async function createInvoice(actor, body) {
    return expectStatus(await as(api, actor).post("/api/invoices").send(body), 201).data.invoice;
  }

  async function setInvoiceStatus(actor, invoice, status) {
    return as(api, actor).patch(`/api/invoices/${invoice._id}/status`).send({ status });
  }

  describe("time entries", () => {
    it("uses the matter's rate and calculates the amount in cents", async () => {
      const matter = await createMatter(api, owner, { hourlyRate: 30000 });
      const entry = await logTime(staff, matter, { durationMinutes: 90 });

      assert.equal(entry.rate, 30000);
      assert.equal(entry.amount, 45000);
      assert.equal(entry.billable, true);
      assert.equal(entry.userId._id, staff.id);
    });

    it("rounds amounts to the nearest cent", async () => {
      const matter = await createMatter(api, owner, { hourlyRate: 10000 });
      const entry = await logTime(lawyer, matter, { durationMinutes: 7 }); // 7/60 * 100.00 = 11.666...
      assert.equal(entry.amount, 1167);
    });

    it("defaults to non-billable on non-hourly matters", async () => {
      const matter = await createMatter(api, owner, { billingType: "pro_bono" });
      const entry = await logTime(lawyer, matter);
      assert.equal(entry.billable, false);
    });

    it("only lets owners and admins log time for others, and stops staff setting rates", async () => {
      const matter = await createMatter(api, owner);

      expectStatus(
        await as(api, lawyer)
          .post("/api/time-entries")
          .send({ matterId: matter._id, userId: staff.id, date: "2026-11-02", durationMinutes: 30, description: "x" }),
        403
      );
      expectStatus(
        await as(api, staff)
          .post("/api/time-entries")
          .send({ matterId: matter._id, date: "2026-11-02", durationMinutes: 30, description: "x", rate: 99999 }),
        403
      );

      const forStaff = await logTime(owner, matter, { userId: staff.id });
      assert.equal(forStaff.userId._id, staff.id);
    });

    it("lets people edit only their own entries and recalculates the amount", async () => {
      const matter = await createMatter(api, owner, { hourlyRate: 20000 });
      const entry = await logTime(staff, matter, { durationMinutes: 60 });

      expectStatus(await as(api, lawyer).patch(`/api/time-entries/${entry._id}`).send({ durationMinutes: 30 }), 403);

      const updated = expectStatus(
        await as(api, staff).patch(`/api/time-entries/${entry._id}`).send({ durationMinutes: 30 }),
        200
      );
      assert.equal(updated.data.timeEntry.amount, 10000);
    });

    it("returns totals for the filtered entries", async () => {
      const matter = await createMatter(api, owner, { hourlyRate: 12000 });
      await logTime(lawyer, matter, { durationMinutes: 60 });
      await logTime(lawyer, matter, { durationMinutes: 30, billable: false });

      const body = expectStatus(await as(api, owner).get(`/api/time-entries?matterId=${matter._id}`), 200);
      assert.deepEqual(body.data.summary, {
        totalMinutes: 90,
        billableMinutes: 60,
        billableAmount: 12000,
        unbilledAmount: 12000,
      });
    });

    it("rejects time on closed matters", async () => {
      const matter = await createMatter(api, owner);
      expectStatus(await as(api, owner).patch(`/api/matters/${matter._id}/status`).send({ status: "closed" }), 200);

      const res = await as(api, lawyer)
        .post("/api/time-entries")
        .send({ matterId: matter._id, date: "2026-11-02", durationMinutes: 30, description: "x" });
      expectStatus(res, 400);
    });
  });

  describe("invoices", () => {
    it("bills all unbilled billable time plus fixed items, with tax", async () => {
      const matter = await createMatter(api, owner, { hourlyRate: 30000 });
      await logTime(lawyer, matter, { durationMinutes: 60 }); // 300.00
      await logTime(lawyer, matter, { durationMinutes: 30 }); // 150.00
      await logTime(lawyer, matter, { durationMinutes: 45, billable: false });

      const invoice = await createInvoice(owner, {
        matterId: matter._id,
        fixedItems: [{ description: "Court filing fee", quantity: 2, unitPrice: 2500 }], // 50.00
        taxRate: 10,
      });

      assert.equal(invoice.status, "draft");
      assert.equal(invoice.invoiceNumber, null);
      assert.equal(invoice.currency, "USD");
      assert.equal(invoice.lineItems.length, 3);
      assert.equal(invoice.subtotal, 50000);
      assert.equal(invoice.taxAmount, 5000);
      assert.equal(invoice.total, 55000);
      assert.equal(invoice.clientId._id, matter.clientId._id);

      const unbilled = expectStatus(
        await as(api, owner).get(`/api/time-entries?matterId=${matter._id}&billed=false&billable=true`),
        200
      );
      assert.equal(unbilled.data.timeEntries.length, 0);
    });

    it("locks invoiced time and refuses to bill it twice", async () => {
      const matter = await createMatter(api, owner);
      const entry = await logTime(lawyer, matter);
      await createInvoice(owner, { matterId: matter._id });

      expectStatus(await as(api, lawyer).patch(`/api/time-entries/${entry._id}`).send({ durationMinutes: 5 }), 400);
      expectStatus(await as(api, lawyer).delete(`/api/time-entries/${entry._id}`), 400);
      expectStatus(await as(api, owner).post("/api/invoices").send({ matterId: matter._id }), 400);
      expectStatus(
        await as(api, owner).post("/api/invoices").send({ matterId: matter._id, timeEntryIds: [entry._id] }),
        400
      );
    });

    it("bills only the chosen entries or date range", async () => {
      const matter = await createMatter(api, owner);
      const october = await logTime(lawyer, matter, { date: "2026-10-15" });
      const november = await logTime(lawyer, matter, { date: "2026-11-15" });

      const byRange = await createInvoice(owner, { matterId: matter._id, timeFrom: "2026-10-01", timeTo: "2026-10-31" });
      assert.deepEqual(
        byRange.lineItems.map((item) => item.timeEntryId),
        [october._id]
      );

      const byId = await createInvoice(owner, { matterId: matter._id, timeEntryIds: [november._id] });
      assert.deepEqual(
        byId.lineItems.map((item) => item.timeEntryId),
        [november._id]
      );
    });

    it("deleting a draft releases its time", async () => {
      const matter = await createMatter(api, owner);
      const entry = await logTime(lawyer, matter);
      const invoice = await createInvoice(owner, { matterId: matter._id });

      expectStatus(await as(api, owner).delete(`/api/invoices/${invoice._id}`), 200);

      const body = expectStatus(await as(api, lawyer).get(`/api/time-entries/${entry._id}`), 200);
      assert.equal(body.data.timeEntry.invoiceId, null);
    });

    it("edits drafts: replaces fixed items, keeps time, recalculates totals", async () => {
      const matter = await createMatter(api, owner, { hourlyRate: 10000 });
      await logTime(lawyer, matter, { durationMinutes: 60 });
      const invoice = await createInvoice(owner, {
        matterId: matter._id,
        fixedItems: [{ description: "Old fee", unitPrice: 1000 }],
      });

      const body = expectStatus(
        await as(api, owner)
          .patch(`/api/invoices/${invoice._id}`)
          .send({ fixedItems: [{ description: "New fee", quantity: 1.5, unitPrice: 2000 }], taxRate: 5 }),
        200
      );
      const updated = body.data.invoice;
      assert.deepEqual(
        updated.lineItems.map((item) => item.kind),
        ["time", "fixed"]
      );
      assert.equal(updated.subtotal, 13000);
      assert.equal(updated.taxAmount, 650);
      assert.equal(updated.total, 13650);
    });

    it("numbers invoices when sent, then follows the allowed status flow", async () => {
      const matter = await createMatter(api, owner);
      await logTime(lawyer, matter);
      const invoice = await createInvoice(owner, { matterId: matter._id });

      const sent = expectStatus(await setInvoiceStatus(owner, invoice, "sent"), 200).data.invoice;
      assert.match(sent.invoiceNumber, /^INV-\d{4}-\d{4}$/);
      assert.ok(sent.issueDate && sent.sentAt);
      const termsDays = (new Date(sent.dueDate) - new Date(sent.issueDate)) / (24 * 60 * 60 * 1000);
      assert.equal(termsDays, 30);

      expectStatus(await as(api, owner).patch(`/api/invoices/${invoice._id}`).send({ notes: "late edit" }), 400);
      expectStatus(await as(api, owner).delete(`/api/invoices/${invoice._id}`), 400);

      const paid = expectStatus(await setInvoiceStatus(owner, invoice, "paid"), 200).data.invoice;
      assert.ok(paid.paidAt);
      expectStatus(await setInvoiceStatus(owner, invoice, "void"), 400);
    });

    it("does not let a draft be marked paid directly", async () => {
      const matter = await createMatter(api, owner);
      const invoice = await createInvoice(owner, {
        matterId: matter._id,
        timeEntryIds: [],
        fixedItems: [{ description: "Flat fee", unitPrice: 100000 }],
      });
      expectStatus(await setInvoiceStatus(owner, invoice, "paid"), 400);
    });

    it("voiding a sent invoice keeps its number and frees the time for re-billing", async () => {
      const matter = await createMatter(api, owner);
      const entry = await logTime(lawyer, matter);
      const invoice = await createInvoice(owner, { matterId: matter._id });
      const sent = expectStatus(await setInvoiceStatus(owner, invoice, "sent"), 200).data.invoice;

      const voided = expectStatus(await setInvoiceStatus(owner, invoice, "void"), 200).data.invoice;
      assert.equal(voided.invoiceNumber, sent.invoiceNumber);
      assert.ok(voided.voidedAt);

      const rebilled = await createInvoice(owner, { matterId: matter._id });
      assert.equal(rebilled.lineItems[0].timeEntryId, entry._id);
    });

    it("gives every sent invoice a unique, increasing number", async () => {
      const numbers = [];
      for (let i = 0; i < 3; i++) {
        const matter = await createMatter(api, owner);
        const invoice = await createInvoice(owner, {
          matterId: matter._id,
          timeEntryIds: [],
          fixedItems: [{ description: "Fee", unitPrice: 100 }],
        });
        numbers.push(expectStatus(await setInvoiceStatus(owner, invoice, "sent"), 200).data.invoice.invoiceNumber);
      }
      const seqs = numbers.map((n) => Number(n.slice(-4)));
      assert.deepEqual(seqs, [seqs[0], seqs[0] + 1, seqs[0] + 2]);
    });

    it("refuses an invoice with nothing on it", async () => {
      const matter = await createMatter(api, owner);
      expectStatus(await as(api, owner).post("/api/invoices").send({ matterId: matter._id }), 400);
    });

    it("lists overdue invoices", async () => {
      const matter = await createMatter(api, owner);
      const invoice = await createInvoice(owner, {
        matterId: matter._id,
        timeEntryIds: [],
        fixedItems: [{ description: "Fee", unitPrice: 100 }],
        issueDate: "2026-01-01",
        dueDate: "2026-01-31",
      });
      await setInvoiceStatus(owner, invoice, "sent");

      const body = expectStatus(await as(api, owner).get("/api/invoices?overdue=true"), 200);
      const ids = body.data.invoices.map((i) => i._id);
      assert.ok(ids.includes(invoice._id));
      assert.equal(body.data.invoices[0].lineItems, undefined, "list omits line items");
    });

    it("restricts invoice management by role and by firm", async () => {
      const matter = await createMatter(api, owner);
      await logTime(lawyer, matter);

      expectStatus(await as(api, staff).post("/api/invoices").send({ matterId: matter._id }), 403);

      const invoice = await createInvoice(lawyer, { matterId: matter._id });
      expectStatus(await as(api, staff).get(`/api/invoices/${invoice._id}`), 200);
      expectStatus(await as(api, otherFirmOwner).get(`/api/invoices/${invoice._id}`), 404);
      expectStatus(await as(api, otherFirmOwner).post("/api/invoices").send({ matterId: matter._id }), 404);
    });

    it("snapshots the firm's currency", async () => {
      expectStatus(await as(api, otherFirmOwner).patch("/api/firm").send({ currency: "eur" }), 200);
      const matter = await createMatter(api, otherFirmOwner);
      const invoice = await createInvoice(otherFirmOwner, {
        matterId: matter._id,
        timeEntryIds: [],
        fixedItems: [{ description: "Fee", unitPrice: 100 }],
      });
      assert.equal(invoice.currency, "EUR");
    });
  });
});
