import env from "./src/config/env.js";
import app from "./src/app.js";
import { connectDatabase, disconnectDatabase } from "./src/config/database.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

let server;
let isShuttingDown = false;

async function start() {
  try {
    await connectDatabase();
  } catch (err) {
    console.error("[server] could not connect to the database:", err.message);
    process.exit(1);
  }

  server = app.listen(env.port, (err) => {
    if (err) {
      console.error("[server] could not start:", err.message);
      return shutdown("listen error", 1);
    }
    console.info(`[server] listening on port ${env.port} (${env.nodeEnv})`);
  });
}

async function shutdown(reason, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.info(`[server] ${reason} received, shutting down`);

  const forceExit = setTimeout(() => {
    console.error("[server] shutdown timed out, forcing exit");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDatabase();
    process.exit(exitCode);
  } catch (err) {
    console.error("[server] error during shutdown:", err.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandled promise rejection:", reason);
  shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  console.error("[server] uncaught exception:", err);
  shutdown("uncaughtException", 1);
});

start();
