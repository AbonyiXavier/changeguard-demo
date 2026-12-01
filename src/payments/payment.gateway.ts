import type {
  CurrencyCode,
  MinorUnitAmount,
} from "../shared/payment-contracts";

export interface PaymentGatewayRequest {
  operationId: string;
  customerId: string;
  amount: MinorUnitAmount;
  currency: CurrencyCode;
}

export type PaymentGatewayOutcome = "SUCCEEDED" | "DECLINED";

export interface PaymentGatewayResult {
  outcome: PaymentGatewayOutcome;
}

export interface PaymentGateway {
  processPayment(request: PaymentGatewayRequest): Promise<PaymentGatewayResult>;
}

export class TransientGatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InMemoryPaymentGateway implements PaymentGateway {
  private readonly completedOperations = new Map<
    string,
    { request: PaymentGatewayRequest; result: PaymentGatewayResult }
  >();
  private requestCount = 0;

  constructor(
    private readonly determineOutcome: (
      request: PaymentGatewayRequest,
    ) => PaymentGatewayOutcome = () => "SUCCEEDED",
  ) {}

  async processPayment(
    request: PaymentGatewayRequest,
  ): Promise<PaymentGatewayResult> {
    this.requestCount += 1;

    const completedOperation = this.completedOperations.get(
      request.operationId,
    );
    if (completedOperation !== undefined) {
      if (!this.hasSameDetails(completedOperation.request, request)) {
        throw new Error(
          "Gateway operation ID was reused with different details",
        );
      }
      return completedOperation.result;
    }

    const result = { outcome: this.determineOutcome(request) };
    this.completedOperations.set(request.operationId, { request, result });
    return result;
  }

  getRequestCount(): number {
    return this.requestCount;
  }

  getProcessedOperationCount(): number {
    return this.completedOperations.size;
  }

  private hasSameDetails(
    first: PaymentGatewayRequest,
    second: PaymentGatewayRequest,
  ): boolean {
    return (
      first.customerId === second.customerId &&
      first.amount === second.amount &&
      first.currency === second.currency
    );
  }
}
