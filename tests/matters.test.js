import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestApp, as, expectStatus, registerFirm, addMember, createClient, createMatter } from "./helpers/testApp.js";

describe("matters", () => {
  let api, stop, owner, lawyer, staff, otherFirmOwner;

  before(async () => {
    ({ api, stop } = await startTestApp());
    owner = await registerFirm(api);
    lawyer = await addMember(api, owner, "lawyer");
    staff = await addMember(api, owner, "staff");
    otherFirmOwner = await registerFirm(api);
  });

  after(() => stop());

  it("creates a matter with a sequential number and the creator as default lead lawyer", async () => {
    const first = await createMatter(api, lawyer);
    const second = await createMatter(api, lawyer);
    const year = new Date().getUTCFullYear();

    assert.match(first.matterNumber, new RegExp(`^M-${year}-\\d{4}$`));
    assert.equal(Number(second.matterNumber.slice(-4)), Number(first.matterNumber.slice(-4)) + 1);
    assert.equal(first.leadLawyerId._id, lawyer.id);
    assert.equal(first.clientId.name, "Jane Client");
    assert.equal(first.status, "open");
  });

  it("numbers matters independently per firm", async () => {
    const matter = await createMatter(api, otherFirmOwner);
    assert.ok(matter.matterNumber.endsWith("-0001"));
  });

  it("does not let staff create matters", async () => {
    const client = await createClient(api, owner);
    const res = await as(api, staff).post("/api/matters").send({ clientId: client._id, title: "Nope" });
    expectStatus(res, 403);
  });

  it("rejects a staff member as lead lawyer and outsiders as team members", async () => {
    const client = await createClient(api, owner);

    const staffLead = await as(api, owner)
      .post("/api/matters")
      .send({ clientId: client._id, title: "X", leadLawyerId: staff.id });
    expectStatus(staffLead, 400);

    const outsider = await as(api, owner)
      .post("/api/matters")
      .send({ clientId: client._id, title: "X", teamMemberIds: [otherFirmOwner.id] });
    expectStatus(outsider, 400);
  });

  it("hides matters from other firms", async () => {
    const matter = await createMatter(api, owner);
    expectStatus(await as(api, otherFirmOwner).get(`/api/matters/${matter._id}`), 404);

    const list = expectStatus(await as(api, otherFirmOwner).get("/api/matters"), 200);
    assert.ok(list.data.matters.every((m) => m._id !== matter._id));
  });

  it("does not open matters for another firm's client", async () => {
    const foreignClient = await createClient(api, otherFirmOwner);
    const res = await as(api, owner).post("/api/matters").send({ clientId: foreignClient._id, title: "X" });
    expectStatus(res, 400);
  });

  it("filters to matters I lead or am on the team of", async () => {
    const mine = await createMatter(api, owner, { leadLawyerId: owner.id, teamMemberIds: [staff.id] });
    await createMatter(api, owner, { leadLawyerId: lawyer.id });

    const body = expectStatus(await as(api, staff).get("/api/matters?mine=true"), 200);
    assert.deepEqual(
      body.data.matters.map((m) => m._id),
      [mine._id]
    );
  });

  it("locks closed matters and blocks archiving a client that still has open matters", async () => {
    const client = await createClient(api, owner);
    const matter = await createMatter(api, owner, { clientId: client._id });

    expectStatus(await as(api, owner).patch(`/api/clients/${client._id}/status`).send({ status: "archived" }), 400);

    const closed = expectStatus(
      await as(api, owner).patch(`/api/matters/${matter._id}/status`).send({ status: "closed" }),
      200
    );
    assert.ok(closed.data.matter.closedAt);

    expectStatus(await as(api, owner).patch(`/api/matters/${matter._id}`).send({ title: "Renamed" }), 400);
    expectStatus(await as(api, owner).patch(`/api/clients/${client._id}/status`).send({ status: "archived" }), 200);

    const forArchived = await as(api, owner).post("/api/matters").send({ clientId: client._id, title: "X" });
    expectStatus(forArchived, 400);
  });

  it("clears optional fields with null", async () => {
    const matter = await createMatter(api, owner, { practiceArea: "Litigation" });
    const body = expectStatus(
      await as(api, owner).patch(`/api/matters/${matter._id}`).send({ practiceArea: null, hourlyRate: null }),
      200
    );
    assert.equal(body.data.matter.practiceArea, undefined);
    assert.equal(body.data.matter.hourlyRate, undefined);
  });
});
