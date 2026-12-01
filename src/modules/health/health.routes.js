import { Router } from "express";
import { isDatabaseConnected } from "../../config/database.js";

const router = Router();

router.get("/", (req, res) => {
  const isHealthy = isDatabaseConnected();

  res.set("Cache-Control", "no-store");
  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    status: isHealthy ? "ok" : "unavailable",
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    checks: {
      database: isHealthy ? "connected" : "disconnected",
    },
  });
});

export default router;
