
import mongoose from "mongoose"; // ODM package for interacting with MongoDB.
import env from "./env.js"; // Provides environment variables and application configuration.

mongoose.set("strictQuery", true); // Ensures query filters follow defined schema paths.
mongoose.set("bufferCommands", false); // Prevents queuing database operations while disconnected.

const options = {
  maxPoolSize: 10, // Maximum number of connections in the pool.
  minPoolSize: 2, // Minimum number of connections to maintain.
  serverSelectionTimeoutMS: 10_000, // Wait up to 10 seconds to select a MongoDB server.
  socketTimeoutMS: 45_000, // Close inactive database sockets after 45 seconds.
  autoIndex: !env.isProduction, // Automatically creates indexes outside production.
  appName: "jurisflow-api", // Identifies the application in MongoDB monitoring.
};

const connection = mongoose.connection; // Gets the active Mongoose connection instance.

connection.on("connected", () => { // Listens for a successful database connection.
  console.info(`[db] connected to ${connection.host}/${connection.name}`);
});

connection.on("disconnected", () => { // Listens when the database connection is lost.
  console.warn("[db] disconnected");
});

connection.on("reconnected", () => { // Listens when the database connection is restored.
  console.info("[db] reconnected");
});

connection.on("error", (err) => { // Listens for database connection errors.
  console.error("[db] connection error:", err.message);
});

export async function connectDatabase() { // Establishes the MongoDB connection.
  await mongoose.connect(env.mongoUri, options); // Connects using the URI and connection options.
  if (options.autoIndex) await buildIndexes(); // Outside production, make sure schema indexes exist.
  return connection; // Returns the active connection instance.
}

// Creates every index declared on the registered models (unique email, matter/invoice numbers, ...).
// Mongoose's own autoIndex runs when a model is compiled, which happens before we connect; with
// bufferCommands disabled that attempt fails silently, so indexes are built explicitly here instead.
// In production run `npm run db:indexes` on deploy.
export async function buildIndexes() {
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
}

export async function disconnectDatabase() { // Closes the MongoDB connection.
  await mongoose.disconnect(); // Disconnects Mongoose from MongoDB.
  console.info("[db] connection closed");
}

export function isDatabaseConnected() { // Checks whether MongoDB is currently connected.
  return connection.readyState === 1; // Returns true if connected, otherwise false.
}
