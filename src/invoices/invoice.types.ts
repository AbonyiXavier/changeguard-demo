import type {
  CurrencyCode,
  MinorUnitAmount,
} from "../shared/payment-contracts";

export interface Invoice {
  id: string;
  paymentId: string;
  customerId: string;
  amount: MinorUnitAmount;
  currency: CurrencyCode;
  createdAt: string;
}
