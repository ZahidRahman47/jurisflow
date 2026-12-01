import express from "express"; //  express package 
import helmet from "helmet"; //middlware for security pruposes 
import cors from "cors"; // cross origin handling middleware 
import cookieParser from "cookie-parser"; // a package using for parsing cookies and headers 
import env from "./config/env.js";
import healthRoutes from "./modules/health/health.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import clientsRoutes from "./modules/clients/clients.routes.js";
import firmRoutes from "./modules/firm/firm.routes.js";
import mattersRoutes from "./modules/matters/matters.routes.js";
import tasksRoutes from "./modules/tasks/tasks.routes.js";
import timeEntriesRoutes from "./modules/timeEntries/timeEntries.routes.js";
import invoicesRoutes from "./modules/invoices/invoices.routes.js";
import notFound from "./shared/middlewares/notFound.js";
import errorHandler from "./shared/middlewares/errorHandler.js";

const app = express();

app.set("trust proxy", env.trustProxy);

app.use(helmet());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/clients", clientsRoutes);
app.use("/api/firm", firmRoutes);
app.use("/api/matters", mattersRoutes);
app.use("/api/tasks", tasksRoutes);
app.use("/api/time-entries", timeEntriesRoutes);
app.use("/api/invoices", invoicesRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
