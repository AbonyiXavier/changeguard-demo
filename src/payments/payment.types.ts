import type {
  CurrencyCode,
  MinorUnitAmount,
  PaymentStatus,
} from "../shared/payment-contracts";

export interface Payment {
  id: string;
  customerId: string;
  amount: MinorUnitAmount;
  currency: CurrencyCode;
  status: PaymentStatus;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  description?: string;
}

export interface NewPayment {
  customerId: string;
  amount: MinorUnitAmount;
  currency: CurrencyCode;
  idempotencyKey: string;
}

export interface PaymentSubmission {
  payment: Payment;
  replayed: boolean;
}
