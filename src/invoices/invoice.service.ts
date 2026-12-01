import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "../shared/errors";
import type { Payment } from "../payments/payment.types";
import type { InvoiceRepository } from "./invoice.repository";
import type { Invoice } from "./invoice.types";

export class InvoiceService {
  constructor(private readonly invoiceRepository: InvoiceRepository) {}

  createOrGetForPayment(payment: Payment): Invoice {
    if (payment.status !== "SUCCEEDED") {
      throw new ConflictError(
        "INVOICE_REQUIRES_SUCCESSFUL_PAYMENT",
        "An invoice can only be generated for a successful payment",
      );
    }

    const existing = this.invoiceRepository.findByPaymentId(payment.id);
    if (existing !== undefined) {
      return existing;
    }

    return this.invoiceRepository.create({
      id: randomUUID(),
      paymentId: payment.id,
      customerId: payment.customerId,
      amount: payment.amount,
      currency: payment.currency,
      createdAt: new Date().toISOString(),
    });
  }

  getById(id: string): Invoice {
    const invoice = this.invoiceRepository.findById(id);
    if (invoice === undefined) {
      throw new NotFoundError("INVOICE_NOT_FOUND", "Invoice not found");
    }
    return invoice;
  }

  getByPaymentId(paymentId: string): Invoice[] {
    const invoice = this.invoiceRepository.findByPaymentId(paymentId);
    return invoice === undefined ? [] : [invoice];
  }
}
