import type { RequestHandler } from "express";
import { z } from "zod";
import { BadRequestError } from "../shared/errors";
import type { CustomerService } from "./customer.service";

const createCustomerSchema = z
  .object({
    name: z.string().trim().min(1),
    email: z
      .string()
      .trim()
      .email()
      .transform((email) => email.toLowerCase()),
  })
  .strict();

const customerIdSchema = z.uuid();

export function createCustomerController(customerService: CustomerService): {
  create: RequestHandler;
  getById: RequestHandler<{ id: string }>;
  getAll: RequestHandler;
} {
  return {
    create: (request, response) => {
      const result = createCustomerSchema.safeParse(request.body);

      if (!result.success) {
        throw new BadRequestError(
          "INVALID_REQUEST",
          "Request body must contain a non-empty name and valid email",
        );
      }

      response.status(201).json(customerService.create(result.data));
    },
    getById: (request, response) => {
      const result = customerIdSchema.safeParse(request.params.id);

      if (!result.success) {
        throw new BadRequestError(
          "INVALID_CUSTOMER_ID",
          "Customer ID is invalid",
        );
      }

      response.status(200).json(customerService.getById(result.data));
    },
    getAll: (_request, response) => {
      response.status(200).json(customerService.getAll());
    },
  };
}
