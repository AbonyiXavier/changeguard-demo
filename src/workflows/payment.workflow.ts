import type { InvoiceService } from "../invoices/invoice.service";
import type { NotificationService } from "../notifications/notification.service";
import { ServiceUnavailableError } from "../shared/errors";
import type { PaymentService } from "../payments/payment.service";
import type { NewPayment, PaymentSubmission } from "../payments/payment.types";

export class PaymentWorkflow {
  constructor(
    private readonly paymentService: Pick<PaymentService, "create" | "getById">,
    private readonly invoiceService: Pick<
      InvoiceService,
      "createOrGetForPayment"
    >,
    private readonly notificationService: Pick<
      NotificationService,
      "sendPaymentConfirmation"
    >,
  ) {}

  async processPayment(input: NewPayment): Promise<PaymentSubmission> {
    const submission = await this.paymentService.create(input);
    if (submission.payment.status !== "SUCCEEDED") {
      return submission;
    }

    try {
      const invoice = this.invoiceService.createOrGetForPayment(
        submission.payment,
      );
      await this.notificationService.sendPaymentConfirmation(
        submission.payment,
        invoice,
      );
    } catch {
      throw new ServiceUnavailableError(
        "PAYMENT_FOLLOW_UP_INCOMPLETE",
        "Payment succeeded but follow-up processing is incomplete; retry with the same Idempotency-Key",
      );
    }

    return submission;
  }

  getPaymentById(id: string) {
    return this.paymentService.getById(id);
  }
}
