import { randomUUID } from "node:crypto";
import type { CustomerService } from "../customers/customer.service";
import { ConflictError } from "../shared/errors";
import type { Invoice } from "../invoices/invoice.types";
import type { Payment } from "../payments/payment.types";
import type { NotificationDelivery } from "./notification.delivery";
import type { NotificationRecord } from "./notification.types";

const PAYMENT_CONFIRMATION = "PAYMENT_CONFIRMATION";

export class NotificationService {
  private readonly inFlightDeliveries = new Map<
    string,
    Promise<NotificationRecord>
  >();

  constructor(
    private readonly customerService: Pick<CustomerService, "getById">,
    private readonly notificationDelivery: NotificationDelivery,
  ) {}

  async sendPaymentConfirmation(
    payment: Payment,
    invoice: Invoice,
  ): Promise<NotificationRecord> {
    if (
      payment.status !== "SUCCEEDED" ||
      invoice.paymentId !== payment.id ||
      invoice.customerId !== payment.customerId
    ) {
      throw new ConflictError(
        "INVALID_PAYMENT_CONFIRMATION",
        "Payment confirmation requires its successful payment and invoice",
      );
    }

    const identifier = `${payment.id}:${PAYMENT_CONFIRMATION}`;
    const existing = this.notificationDelivery.findByIdentifier(identifier);
    if (existing !== undefined) {
      return existing;
    }

    const activeDelivery = this.inFlightDeliveries.get(identifier);
    if (activeDelivery !== undefined) {
      return activeDelivery;
    }

    const operation = this.deliverPaymentConfirmation(
      identifier,
      payment,
      invoice,
    );
    this.inFlightDeliveries.set(identifier, operation);

    try {
      return await operation;
    } finally {
      if (this.inFlightDeliveries.get(identifier) === operation) {
        this.inFlightDeliveries.delete(identifier);
      }
    }
  }

  private async deliverPaymentConfirmation(
    identifier: string,
    payment: Payment,
    invoice: Invoice,
  ): Promise<NotificationRecord> {
    const customer = this.customerService.getById(payment.customerId);
    const notification: NotificationRecord = {
      id: randomUUID(),
      customerId: payment.customerId,
      paymentId: payment.id,
      invoiceId: invoice.id,
      recipient: customer.email,
      type: PAYMENT_CONFIRMATION,
      createdAt: new Date().toISOString(),
    };

    return this.notificationDelivery.deliver(identifier, notification);
  }
}
