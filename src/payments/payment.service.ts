import { randomUUID } from "node:crypto";
import type { CustomerService } from "../customers/customer.service";
import type { PaymentStatus } from "../shared/payment-contracts";
import { ConflictError, NotFoundError } from "../shared/errors";
import { retry, type RetryOptions } from "../shared/retry";
import type { PaymentGateway } from "./payment.gateway";
import { TransientGatewayError } from "./payment.gateway";
import type { PaymentRepository } from "./payment.repository";
import type { NewPayment, Payment, PaymentSubmission } from "./payment.types";

const MAX_GATEWAY_ATTEMPTS = 3;

const defaultRetryWait: RetryOptions["waitBeforeRetry"] = (attempt) =>
  new Promise((resolve) => setTimeout(resolve, attempt * 10));

export class PaymentService {
  private readonly inFlightPayments = new Map<string, Promise<Payment>>();

  constructor(
    private readonly paymentRepository: PaymentRepository,
    private readonly customerService: Pick<CustomerService, "getById">,
    private readonly paymentGateway: PaymentGateway,
    private readonly waitBeforeRetry: RetryOptions["waitBeforeRetry"] = defaultRetryWait,
  ) {}

  async create(input: NewPayment): Promise<PaymentSubmission> {
    this.customerService.getById(input.customerId);

    const lookupKey = this.idempotencyLookupKey(
      input.customerId,
      input.idempotencyKey,
    );
    const existing = this.paymentRepository.findByIdempotencyKey(
      input.customerId,
      input.idempotencyKey,
    );

    if (existing !== undefined) {
      this.ensureSameRequest(existing, input);
      const activeOperation = this.inFlightPayments.get(lookupKey);
      const payment =
        activeOperation === undefined ? existing : await activeOperation;
      return { payment, replayed: true };
    }

    const now = new Date().toISOString();
    const payment: Payment = {
      id: randomUUID(),
      customerId: input.customerId,
      amount: input.amount,
      currency: input.currency,
      status: "PENDING",
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };

    this.paymentRepository.create(payment);
    const operation = this.processGatewayOperation(payment);
    this.inFlightPayments.set(lookupKey, operation);

    try {
      return { payment: await operation, replayed: false };
    } finally {
      if (this.inFlightPayments.get(lookupKey) === operation) {
        this.inFlightPayments.delete(lookupKey);
      }
    }
  }

  getById(id: string): Payment {
    const payment = this.paymentRepository.findById(id);

    if (payment === undefined) {
      throw new NotFoundError("PAYMENT_NOT_FOUND", "Payment not found");
    }

    return payment;
  }

  private async processGatewayOperation(payment: Payment): Promise<Payment> {
    let status: PaymentStatus;

    try {
      const result = await retry(
        () =>
          this.paymentGateway.processPayment({
            operationId: randomUUID(),
            customerId: payment.customerId,
            amount: payment.amount,
            currency: payment.currency,
          }),
        {
          maxAttempts: MAX_GATEWAY_ATTEMPTS,
          shouldRetry: (error) => error instanceof TransientGatewayError,
          waitBeforeRetry: this.waitBeforeRetry,
        },
      );

      status = result.outcome === "SUCCEEDED" ? "SUCCEEDED" : "FAILED";
    } catch {
      // An exhausted or unclassified gateway error may have succeeded remotely.
      status = "PENDING";
    }

    return this.paymentRepository.update({
      ...payment,
      status,
      updatedAt: new Date().toISOString(),
    });
  }

  private ensureSameRequest(payment: Payment, input: NewPayment): void {
    if (
      payment.amount !== input.amount ||
      payment.currency !== input.currency
    ) {
      throw new ConflictError(
        "IDEMPOTENCY_KEY_REUSED",
        "Idempotency key was already used with different payment details",
      );
    }
  }

  private idempotencyLookupKey(
    customerId: string,
    idempotencyKey: string,
  ): string {
    return JSON.stringify([customerId, idempotencyKey]);
  }
}
