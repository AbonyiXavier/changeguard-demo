import type { RequestHandler } from "express";
import { z } from "zod";
import { BadRequestError } from "../shared/errors";
import { SUPPORTED_CURRENCIES } from "../shared/payment-contracts";
import type { PaymentWorkflow } from "../workflows/payment.workflow";

const createPaymentSchema = z
  .object({
    customerId: z.uuid(),
    amount: z.number().int().positive().refine(Number.isSafeInteger),
    currency: z.enum(SUPPORTED_CURRENCIES),
  })
  .strict();

const paymentIdSchema = z.uuid();
const idempotencyKeySchema = z.string().max(255).trim().min(1);

export function createPaymentController(paymentWorkflow: PaymentWorkflow): {
  create: RequestHandler;
  getById: RequestHandler<{ id: string }>;
} {
  return {
    create: async (request, response) => {
      const idempotencyKeyResult = idempotencyKeySchema.safeParse(
        request.get("Idempotency-Key"),
      );
      if (!idempotencyKeyResult.success) {
        throw new BadRequestError(
          "INVALID_IDEMPOTENCY_KEY",
          "Idempotency-Key header is required and must be at most 255 characters",
        );
      }

      const paymentResult = createPaymentSchema.safeParse(request.body);
      if (!paymentResult.success) {
        throw new BadRequestError(
          "INVALID_REQUEST",
          "Request body must contain a customer ID, positive safe integer amount, and supported currency",
        );
      }

      const submission = await paymentWorkflow.processPayment({
        ...paymentResult.data,
        idempotencyKey: idempotencyKeyResult.data,
      });

      response.status(submission.replayed ? 200 : 201).json(submission.payment);
    },
    getById: (request, response) => {
      const result = paymentIdSchema.safeParse(request.params.id);
      if (!result.success) {
        throw new BadRequestError(
          "INVALID_PAYMENT_ID",
          "Payment ID is invalid",
        );
      }

      response.status(200).json(paymentWorkflow.getPaymentById(result.data));
    },
  };
}
