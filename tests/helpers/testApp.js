import assert from "node:assert/strict";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import supertest from "supertest";

export const PASSWORD = "correct-horse-battery";

let uniqueId = 0;
const nextId = () => `${process.pid}-${++uniqueId}`;

/**
 * Boots the real app against a throwaway in-memory MongoDB replica set
 * (a replica set is required because registration and invoicing use transactions).
 * Environment variables must be set before the app is imported, because env.js validates on import.
 */
export async function startTestApp() {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });

  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = replSet.getUri("jurisflow-test");
  process.env.JWT_ACCESS_SECRET = "test-only-secret-that-is-at-least-32-characters-long";

  const silence = console.info;
  console.info = () => {};

  const { default: app } = await import("../../src/app.js");
  const { connectDatabase, disconnectDatabase } = await import("../../src/config/database.js");
  await connectDatabase(); // also builds indexes, since NODE_ENV is not production

  const api = supertest(app);

  async function stop() {
    await disconnectDatabase();
    await replSet.stop();
    console.info = silence;
  }

  return { api, stop };
}

/** Wraps supertest so every request carries the actor's access token. */
export function as(api, actor) {
  const withAuth = (request) => request.set("Authorization", `Bearer ${actor.token}`);
  return {
    get: (url) => withAuth(api.get(url)),
    post: (url) => withAuth(api.post(url)),
    patch: (url) => withAuth(api.patch(url)),
    delete: (url) => withAuth(api.delete(url)),
  };
}

export function expectStatus(res, status) {
  assert.equal(res.status, status, `expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Registers a brand-new firm through the API and returns its owner. */
export async function registerFirm(api) {
  const id = nextId();
  const res = await api.post("/api/auth/register").send({
    firmName: `Firm ${id}`,
    firstName: "Olivia",
    lastName: "Owner",
    email: `owner-${id}@example.com`,
    password: PASSWORD,
  });
  const body = expectStatus(res, 201);
  const { user, accessToken } = body.data;
  return { token: accessToken, id: user._id, firmId: user.firmId, role: user.role };
}

/** Adds an active member with the given role to the owner's firm and signs them in. */
export async function addMember(api, owner, role) {
  const { default: User } = await import("../../src/modules/users/user.model.js");
  const id = nextId();
  const email = `${role}-${id}@example.com`;

  await User.create({
    firmId: owner.firmId,
    firstName: role,
    lastName: "Member",
    email,
    password: PASSWORD,
    role,
    status: "active",
    isEmailVerified: true,
  });

  const body = expectStatus(await api.post("/api/auth/login").send({ email, password: PASSWORD }), 200);
  const { user, accessToken } = body.data;
  return { token: accessToken, id: user._id, firmId: user.firmId, role: user.role };
}

export async function createClient(api, actor, overrides = {}) {
  const res = await as(api, actor).post("/api/clients").send({ type: "individual", name: "Jane Client", ...overrides });
  return expectStatus(res, 201).data.client;
}

export async function createMatter(api, actor, overrides = {}) {
  const clientId = overrides.clientId ?? (await createClient(api, actor))._id;
  const res = await as(api, actor)
    .post("/api/matters")
    .send({ title: "Smith v. Jones", hourlyRate: 30000, ...overrides, clientId });
  return expectStatus(res, 201).data.matter;
}
