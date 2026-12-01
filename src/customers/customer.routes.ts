import { Router } from "express";
import type { CustomerService } from "./customer.service";
import { createCustomerController } from "./customer.controller";

export function createCustomerRoutes(customerService: CustomerService): Router {
  const router = Router();
  const controller = createCustomerController(customerService);

  router.post("/", controller.create);
  router.get("/", controller.getAll);
  router.get("/:id", controller.getById);

  return router;
}
