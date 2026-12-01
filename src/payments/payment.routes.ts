import { Router } from "express";
import type { PaymentWorkflow } from "../workflows/payment.workflow";
import { createPaymentController } from "./payment.controller";

export function createPaymentRoutes(paymentWorkflow: PaymentWorkflow): Router {
  const router = Router();
  const controller = createPaymentController(paymentWorkflow);

  router.post("/", controller.create);
  router.get("/:id", controller.getById);

  return router;
}
