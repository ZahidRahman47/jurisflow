import { Router } from "express";
import * as invoices from "./invoices.controller.js";
import authenticate from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import validate from "../../shared/middlewares/validate.js";
import {
  invoiceIdParamsSchema,
  listInvoicesQuerySchema,
  createInvoiceSchema,
  updateInvoiceSchema,
  updateInvoiceStatusSchema,
} from "./invoices.validators.js";

const router = Router();

const canManageInvoices = authorize("owner", "admin", "lawyer");
const validateInvoiceId = validate(invoiceIdParamsSchema, "params");

router.use(authenticate);

router.get("/", validate(listInvoicesQuerySchema, "query"), invoices.listInvoices);
router.post("/", canManageInvoices, validate(createInvoiceSchema), invoices.createInvoice);

router.get("/:id", validateInvoiceId, invoices.getInvoice);
router.patch("/:id", canManageInvoices, validateInvoiceId, validate(updateInvoiceSchema), invoices.updateInvoice);
router.patch(
  "/:id/status",
  canManageInvoices,
  validateInvoiceId,
  validate(updateInvoiceStatusSchema),
  invoices.updateInvoiceStatus
);
router.delete("/:id", canManageInvoices, validateInvoiceId, invoices.deleteInvoice);

export default router;
