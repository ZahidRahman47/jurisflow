import { Router } from "express";
import * as clients from "./clients.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import validate from "../../shared/middlewares/validate.js";
import {
  clientIdParamsSchema,
  listClientsQuerySchema,
  createClientSchema,
  updateClientSchema,
  updateClientStatusSchema,
} from "./clients.validators.js";

const router = Router();

const canArchiveClients = authorize("owner", "admin", "lawyer");
const validateClientId = validate(clientIdParamsSchema, "params");

router.use(authenticate);

router.get("/", validate(listClientsQuerySchema, "query"), clients.listClients);
router.post("/", validate(createClientSchema), clients.createClient);

router.get("/:id", validateClientId, clients.getClient);
router.patch("/:id", validateClientId, validate(updateClientSchema), clients.updateClient);
router.patch(
  "/:id/status",
  canArchiveClients,
  validateClientId,
  validate(updateClientStatusSchema),
  clients.updateClientStatus
);

export default router;
