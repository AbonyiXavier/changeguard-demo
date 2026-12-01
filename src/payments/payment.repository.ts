import type { Payment } from "./payment.types";

export interface PaymentRepository {
  create(payment: Payment): Payment;
  update(payment: Payment): Payment;
  findById(id: string): Payment | undefined;
  findByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
  ): Payment | undefined;
}

export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly paymentsById = new Map<string, Payment>();
  private readonly paymentIdsByIdempotencyKey = new Map<string, string>();

  create(payment: Payment): Payment {
    this.paymentsById.set(payment.id, payment);
    this.paymentIdsByIdempotencyKey.set(
      this.idempotencyLookupKey(payment.customerId, payment.idempotencyKey),
      payment.id,
    );
    return payment;
  }

  update(payment: Payment): Payment {
    this.paymentsById.set(payment.id, payment);
    return payment;
  }

  findById(id: string): Payment | undefined {
    return this.paymentsById.get(id);
  }

  findByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
  ): Payment | undefined {
    const paymentId = this.paymentIdsByIdempotencyKey.get(
      this.idempotencyLookupKey(customerId, idempotencyKey),
    );
    return paymentId === undefined
      ? undefined
      : this.paymentsById.get(paymentId);
  }

  private idempotencyLookupKey(
    customerId: string,
    idempotencyKey: string,
  ): string {
    return JSON.stringify([customerId, idempotencyKey]);
  }
}
