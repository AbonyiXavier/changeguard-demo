import { InMemoryCustomerRepository } from "../src/customers/customer.repository";
import { CustomerService as CustomerServiceImplementation } from "../src/customers/customer.service";
import {
  InMemoryPaymentGateway,
  TransientGatewayError,
  type PaymentGateway,
  type PaymentGatewayRequest,
  type PaymentGatewayResult,
} from "../src/payments/payment.gateway";
import { InMemoryPaymentRepository } from "../src/payments/payment.repository";
import { PaymentService } from "../src/payments/payment.service";

interface ServiceContext {
  service: PaymentService;
  customerId: string;
  repository: InMemoryPaymentRepository;
  customerService: CustomerServiceImplementation;
}

function createServiceContext(
  gateway: PaymentGateway,
  waitBeforeRetry: (attempt: number) => Promise<void> = async () => {},
): ServiceContext {
  const customerRepository = new InMemoryCustomerRepository();
  const customerService = new CustomerServiceImplementation(customerRepository);
  const customer = customerService.create({
    name: "Jane Doe",
    email: "jane@example.com",
  });
  const repository = new InMemoryPaymentRepository();

  return {
    service: new PaymentService(
      repository,
      customerService,
      gateway,
      waitBeforeRetry,
    ),
    customerId: customer.id,
    repository,
    customerService,
  };
}

function paymentInput(customerId: string, idempotencyKey = "payment-1") {
  return {
    customerId,
    amount: 12_500,
    currency: "SEK" as const,
    idempotencyKey,
  };
}

describe("PaymentService", () => {
  it("creates a successful payment", async () => {
    const gateway = new InMemoryPaymentGateway();
    const { service, customerId } = createServiceContext(gateway);

    const submission = await service.create(paymentInput(customerId));

    expect(submission.replayed).toBe(false);
    expect(submission.payment).toMatchObject({
      customerId,
      amount: 12_500,
      currency: "SEK",
      status: "SUCCEEDED",
      idempotencyKey: "payment-1",
    });
    expect(submission.payment.id).toEqual(
      expect.stringMatching(/^[0-9a-f-]{36}$/i),
    );
    expect(new Date(submission.payment.createdAt).toISOString()).toBe(
      submission.payment.createdAt,
    );
    expect(new Date(submission.payment.updatedAt).toISOString()).toBe(
      submission.payment.updatedAt,
    );
    expect(
      new Date(submission.payment.updatedAt).getTime(),
    ).toBeGreaterThanOrEqual(new Date(submission.payment.createdAt).getTime());
    expect(gateway.getProcessedOperationCount()).toBe(1);
  });

  it("records a definitive decline as a terminal failure", async () => {
    const gateway = new InMemoryPaymentGateway(() => "DECLINED");
    const { service, customerId } = createServiceContext(gateway);

    const submission = await service.create(paymentInput(customerId));

    expect(submission.payment.status).toBe("FAILED");
    expect(gateway.getRequestCount()).toBe(1);
    expect(gateway.getProcessedOperationCount()).toBe(1);

    const replay = await service.create(paymentInput(customerId));
    expect(replay.payment.status).toBe("FAILED");
    expect(replay.replayed).toBe(true);
    expect(gateway.getRequestCount()).toBe(1);
  });

  it("coalesces concurrent requests with the same idempotency key", async () => {
    const gateway = new InMemoryPaymentGateway();
    const { service, customerId } = createServiceContext(gateway);

    const submissions = await Promise.all([
      service.create(paymentInput(customerId)),
      service.create(paymentInput(customerId)),
    ]);

    expect(submissions.map(({ replayed }) => replayed).sort()).toEqual([
      false,
      true,
    ]);
    expect(submissions[0]?.payment.id).toBe(submissions[1]?.payment.id);
    expect(gateway.getRequestCount()).toBe(1);
    expect(gateway.getProcessedOperationCount()).toBe(1);
  });

  it("retries explicitly transient gateway failures with the same operation ID", async () => {
    const completedGateway = new InMemoryPaymentGateway();
    let attempts = 0;
    const operationIds: string[] = [];
    const gateway: PaymentGateway = {
      processPayment: async (request: PaymentGatewayRequest) => {
        attempts += 1;
        operationIds.push(request.operationId);
        if (attempts < 3) {
          throw new TransientGatewayError("Temporary gateway unavailability");
        }
        return completedGateway.processPayment(request);
      },
    };
    const waitBeforeRetry = jest.fn(async (_attempt: number) => {});
    const { service, customerId } = createServiceContext(
      gateway,
      waitBeforeRetry,
    );

    const submission = await service.create(paymentInput(customerId));

    expect(submission.payment.status).toBe("SUCCEEDED");
    expect(attempts).toBe(3);
    expect(new Set(operationIds).size).toBe(1);
    expect(waitBeforeRetry).toHaveBeenCalledTimes(2);
    expect(completedGateway.getProcessedOperationCount()).toBe(1);
  });

  it("does not retry unclassified gateway errors", async () => {
    let attempts = 0;
    const gateway: PaymentGateway = {
      processPayment: async () => {
        attempts += 1;
        throw new Error("Unclassified gateway failure");
      },
    };
    const waitBeforeRetry = jest.fn(async (_attempt: number) => {});
    const { service, customerId } = createServiceContext(
      gateway,
      waitBeforeRetry,
    );

    const submission = await service.create(paymentInput(customerId));

    expect(submission.payment.status).toBe("PENDING");
    expect(attempts).toBe(1);
    expect(waitBeforeRetry).not.toHaveBeenCalled();
  });

  it("recovers a remote success after the first response is lost without duplicate charges", async () => {
    const completedGateway = new InMemoryPaymentGateway();
    let attempts = 0;
    const gateway: PaymentGateway = {
      processPayment: async (
        request: PaymentGatewayRequest,
      ): Promise<PaymentGatewayResult> => {
        attempts += 1;
        const result = await completedGateway.processPayment(request);
        if (attempts === 1) {
          throw new TransientGatewayError("Gateway response was lost");
        }
        return result;
      },
    };
    const { service, customerId } = createServiceContext(gateway);

    const submission = await service.create(paymentInput(customerId));

    expect(submission.payment.status).toBe("SUCCEEDED");
    expect(attempts).toBe(2);
    expect(completedGateway.getRequestCount()).toBe(2);
    expect(completedGateway.getProcessedOperationCount()).toBe(1);
  });

  it("leaves an ambiguous exhausted operation pending and does not retry it on replay", async () => {
    let attempts = 0;
    const operationIds: string[] = [];
    const gateway: PaymentGateway = {
      processPayment: async (request: PaymentGatewayRequest) => {
        attempts += 1;
        operationIds.push(request.operationId);
        throw new TransientGatewayError("Gateway outcome is unknown");
      },
    };
    const { service, customerId, repository } = createServiceContext(gateway);

    const first = await service.create(paymentInput(customerId));
    const replay = await service.create(paymentInput(customerId));

    expect(first.payment.status).toBe("PENDING");
    expect(replay.payment).toEqual(first.payment);
    expect(replay.replayed).toBe(true);
    expect(attempts).toBe(3);
    expect(new Set(operationIds).size).toBe(1);
    expect(repository.findById(first.payment.id)?.status).toBe("PENDING");
  });

  it("rejects an idempotency key reused with different payment details", async () => {
    const gateway = new InMemoryPaymentGateway();
    const { service, customerId } = createServiceContext(gateway);
    await service.create(paymentInput(customerId));

    await expect(
      service.create({ ...paymentInput(customerId), amount: 12_501 }),
    ).rejects.toMatchObject({
      code: "IDEMPOTENCY_KEY_REUSED",
      statusCode: 409,
    });
    expect(gateway.getRequestCount()).toBe(1);
  });

  it("scopes idempotency keys to individual customers", async () => {
    const gateway = new InMemoryPaymentGateway();
    const { service, customerId, repository, customerService } =
      createServiceContext(gateway);
    const secondCustomer = customerService.create({
      name: "Alex Doe",
      email: "alex@example.com",
    });

    const first = await service.create(paymentInput(customerId, "shared-key"));
    const second = await service.create(
      paymentInput(secondCustomer.id, "shared-key"),
    );

    expect(first.payment.id).not.toBe(second.payment.id);
    expect(repository.findByIdempotencyKey(customerId, "shared-key")).toEqual(
      first.payment,
    );
    expect(gateway.getProcessedOperationCount()).toBe(2);
  });

  it("returns a missing-customer application error before gateway invocation", async () => {
    const gateway = new InMemoryPaymentGateway();
    const { service } = createServiceContext(gateway);

    await expect(
      service.create(paymentInput("00000000-0000-4000-8000-000000000000")),
    ).rejects.toMatchObject({ code: "CUSTOMER_NOT_FOUND", statusCode: 404 });
    expect(gateway.getRequestCount()).toBe(0);
  });
});
