import type { RequestHandler } from "express";
import { z } from "zod";
import { BadRequestError } from "../shared/errors";
import type { InvoiceService } from "./invoice.service";

const invoiceIdSchema = z.uuid();
const paymentIdSchema = z.uuid();

export function createInvoiceController(invoiceService: InvoiceService): {
  getById: RequestHandler<{ id: string }>;
  getByPaymentId: RequestHandler;
} {
  return {
    getById: (request, response) => {
      const result = invoiceIdSchema.safeParse(request.params.id);
      if (!result.success) {
        throw new BadRequestError(
          "INVALID_INVOICE_ID",
          "Invoice ID is invalid",
        );
      }

      response.status(200).json(invoiceService.getById(result.data));
    },
    getByPaymentId: (request, response) => {
      const result = paymentIdSchema.safeParse(request.query.paymentId);
      if (!result.success) {
        throw new BadRequestError(
          "INVALID_PAYMENT_ID",
          "A valid paymentId query parameter is required",
        );
      }

      response.status(200).json(invoiceService.getByPaymentId(result.data));
    },
  };
}
