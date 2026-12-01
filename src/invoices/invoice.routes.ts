import { Router } from "express";
import type { InvoiceService } from "./invoice.service";
import { createInvoiceController } from "./invoice.controller";

export function createInvoiceRoutes(invoiceService: InvoiceService): Router {
  const router = Router();
  const controller = createInvoiceController(invoiceService);

  router.get("/", controller.getByPaymentId);
  router.get("/:id", controller.getById);

  return router;
}
