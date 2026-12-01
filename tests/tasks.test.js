import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestApp, as, expectStatus, registerFirm, addMember, createMatter } from "./helpers/testApp.js";

const DAY = 24 * 60 * 60 * 1000;

describe("tasks", () => {
  let api, stop, owner, lawyer, staff, otherFirmOwner, matter;

  before(async () => {
    ({ api, stop } = await startTestApp());
    owner = await registerFirm(api);
    lawyer = await addMember(api, owner, "lawyer");
    staff = await addMember(api, owner, "staff");
    otherFirmOwner = await registerFirm(api);
    matter = await createMatter(api, owner);
  });

  after(() => stop());

  async function createTask(actor, body) {
    return expectStatus(await as(api, actor).post("/api/tasks").send(body), 201).data.task;
  }

  it("lets any member create a task on a matter and assign it", async () => {
    const task = await createTask(staff, {
      title: "Draft discovery requests",
      matterId: matter._id,
      assigneeId: lawyer.id,
      priority: "high",
    });

    assert.equal(task.status, "todo");
    assert.equal(task.matterId.matterNumber, matter.matterNumber);
    assert.equal(task.assigneeId._id, lawyer.id);
  });

  it("rejects assignees from another firm", async () => {
    const res = await as(api, owner).post("/api/tasks").send({ title: "X", assigneeId: otherFirmOwner.id });
    expectStatus(res, 400);
  });

  it("lists my overdue tasks and excludes completed ones", async () => {
    const overdue = await createTask(owner, {
      title: "Overdue",
      assigneeId: lawyer.id,
      dueDate: new Date(Date.now() - DAY).toISOString(),
    });
    const done = await createTask(owner, {
      title: "Overdue but done",
      assigneeId: lawyer.id,
      dueDate: new Date(Date.now() - DAY).toISOString(),
    });
    await createTask(owner, { title: "Future", assigneeId: lawyer.id, dueDate: new Date(Date.now() + DAY).toISOString() });

    const completed = expectStatus(
      await as(api, lawyer).patch(`/api/tasks/${done._id}/status`).send({ status: "done" }),
      200
    );
    assert.ok(completed.data.task.completedAt);

    const body = expectStatus(await as(api, lawyer).get("/api/tasks?mine=true&overdue=true"), 200);
    assert.deepEqual(
      body.data.tasks.map((t) => t._id),
      [overdue._id]
    );

    const none = expectStatus(await as(api, lawyer).get("/api/tasks?overdue=true&status=done"), 200);
    assert.equal(none.data.tasks.length, 0);
  });

  it("sorts by due date when asked", async () => {
    const m = await createMatter(api, owner);
    const later = await createTask(owner, { title: "Later", matterId: m._id, dueDate: "2030-02-01" });
    const sooner = await createTask(owner, { title: "Sooner", matterId: m._id, dueDate: "2030-01-01" });

    const body = expectStatus(await as(api, owner).get(`/api/tasks?matterId=${m._id}&sort=dueDate`), 200);
    assert.deepEqual(
      body.data.tasks.map((t) => t._id),
      [sooner._id, later._id]
    );
  });

  it("only lets the creator, an owner or an admin delete a task", async () => {
    const task = await createTask(lawyer, { title: "Lawyer's task" });

    expectStatus(await as(api, staff).delete(`/api/tasks/${task._id}`), 403);
    expectStatus(await as(api, lawyer).delete(`/api/tasks/${task._id}`), 200);
    expectStatus(await as(api, lawyer).get(`/api/tasks/${task._id}`), 404);

    const another = await createTask(staff, { title: "Staff task" });
    expectStatus(await as(api, owner).delete(`/api/tasks/${another._id}`), 200);
  });

  it("does not add tasks to closed matters or leak tasks across firms", async () => {
    const closing = await createMatter(api, owner);
    const task = await createTask(owner, { title: "Before closing", matterId: closing._id });
    expectStatus(await as(api, owner).patch(`/api/matters/${closing._id}/status`).send({ status: "closed" }), 200);

    expectStatus(await as(api, owner).post("/api/tasks").send({ title: "After", matterId: closing._id }), 400);
    expectStatus(await as(api, otherFirmOwner).get(`/api/tasks/${task._id}`), 404);
  });

  it("validates input", async () => {
    const res = await as(api, owner).post("/api/tasks").send({ title: "", priority: "whenever" });
    const body = expectStatus(res, 400);
    const fields = body.errors.map((e) => e.field).sort();
    assert.deepEqual(fields, ["priority", "title"]);
  });
});
