import request from "supertest";
import { z } from "zod";
import { createApp } from "../src/app";
import {
  InMemoryInvoiceRepository,
  type InvoiceRepository,
} from "../src/invoices/invoice.repository";
import type { Invoice } from "../src/invoices/invoice.types";
import {
  InMemoryNotificationDelivery,
  type NotificationDelivery,
} from "../src/notifications/notification.delivery";
import type { NotificationRecord } from "../src/notifications/notification.types";
import {
  InMemoryPaymentGateway,
  type PaymentGateway,
  type PaymentGatewayRequest,
  type PaymentGatewayResult,
} from "../src/payments/payment.gateway";

const uuidSchema = z.uuid();
const paymentBody = {
  amount: 12_500,
  currency: "SEK",
};
const nonSuccessGatewayCases: ReadonlyArray<
  readonly [string, PaymentGateway, "FAILED" | "PENDING"]
> = [
  ["declined", new InMemoryPaymentGateway(() => "DECLINED"), "FAILED"],
  [
    "ambiguous",
    {
      processPayment: async () => {
        throw new Error("Gateway outcome is unknown");
      },
    },
    "PENDING",
  ],
];

class CapturingGateway implements PaymentGateway {
  readonly requests: PaymentGatewayRequest[] = [];

  constructor(private readonly gateway = new InMemoryPaymentGateway()) {}

  processPayment(
    request: PaymentGatewayRequest,
  ): Promise<PaymentGatewayResult> {
    this.requests.push(request);
    return this.gateway.processPayment(request);
  }
}

class FailOnceInvoiceRepository implements InvoiceRepository {
  private readonly repository = new InMemoryInvoiceRepository();
  private shouldFail = true;

  create(invoice: Invoice): Invoice {
    if (this.shouldFail) {
      this.shouldFail = false;
      throw new Error("Invoice storage is temporarily unavailable");
    }
    return this.repository.create(invoice);
  }

  findById(id: string): Invoice | undefined {
    return this.repository.findById(id);
  }

  findByPaymentId(paymentId: string): Invoice | undefined {
    return this.repository.findByPaymentId(paymentId);
  }
}

class FailOnceNotificationDelivery implements NotificationDelivery {
  private readonly delivery = new InMemoryNotificationDelivery();
  private shouldFail = true;

  findByIdentifier(identifier: string): NotificationRecord | undefined {
    return this.delivery.findByIdentifier(identifier);
  }

  async deliver(
    identifier: string,
    notification: NotificationRecord,
  ): Promise<NotificationRecord> {
    if (this.shouldFail) {
      this.shouldFail = false;
      throw new Error("Simulated notification delivery failure");
    }
    return this.delivery.deliver(identifier, notification);
  }

  getDeliveredCount(): number {
    return this.delivery.getDeliveredCount();
  }
}

async function createCustomer(
  app: ReturnType<typeof createApp>,
): Promise<string> {
  const response = await request(app)
    .post("/api/customers")
    .send({ name: "Jane Doe", email: "jane@example.com" });
  return uuidSchema.parse(response.body.id);
}

function submitPayment(
  app: ReturnType<typeof createApp>,
  customerId: string,
  idempotencyKey: string,
) {
  return request(app)
    .post("/api/payments")
    .set("Idempotency-Key", idempotencyKey)
    .send({ ...paymentBody, customerId });
}

describe("payment workflow", () => {
  it("creates one invoice and confirmation for a successful payment", async () => {
    const delivery = new InMemoryNotificationDelivery();
    const app = createApp({ notificationDelivery: delivery });
    const customerId = await createCustomer(app);
    const paymentResponse = await submitPayment(
      app,
      customerId,
      "workflow-success",
    );

    expect(paymentResponse.status).toBe(201);
    expect(paymentResponse.body.status).toBe("SUCCEEDED");

    const invoiceListResponse = await request(app).get(
      `/api/invoices?paymentId=${paymentResponse.body.id}`,
    );
    expect(invoiceListResponse.status).toBe(200);
    expect(invoiceListResponse.body).toHaveLength(1);
    expect(invoiceListResponse.body[0]).toMatchObject({
      paymentId: paymentResponse.body.id,
      customerId,
      amount: paymentResponse.body.amount,
      currency: paymentResponse.body.currency,
    });

    const invoiceId = uuidSchema.parse(invoiceListResponse.body[0].id);
    const invoiceResponse = await request(app).get(
      `/api/invoices/${invoiceId}`,
    );
    expect(invoiceResponse.status).toBe(200);
    expect(invoiceResponse.body).toEqual(invoiceListResponse.body[0]);

    const notification = delivery.findByIdentifier(
      `${paymentResponse.body.id}:PAYMENT_CONFIRMATION`,
    );
    expect(notification).toMatchObject({
      customerId,
      paymentId: paymentResponse.body.id,
      invoiceId,
      recipient: "jane@example.com",
      type: "PAYMENT_CONFIRMATION",
    });
    expect(delivery.getDeliveredCount()).toBe(1);
  });

  it.each(nonSuccessGatewayCases)(
    "does not create invoices or notifications for a %s payment",
    async (_name, gateway, expectedStatus) => {
      const delivery = new InMemoryNotificationDelivery();
      const app = createApp({
        paymentGateway: gateway,
        notificationDelivery: delivery,
      });
      const customerId = await createCustomer(app);
      const paymentResponse = await submitPayment(
        app,
        customerId,
        `workflow-${expectedStatus.toLowerCase()}`,
      );

      expect(paymentResponse.status).toBe(201);
      expect(paymentResponse.body.status).toBe(expectedStatus);

      const invoiceResponse = await request(app).get(
        `/api/invoices?paymentId=${paymentResponse.body.id}`,
      );
      expect(invoiceResponse.body).toEqual([]);
      expect(delivery.getDeliveredCount()).toBe(0);
    },
  );

  it("replays a successful payment without duplicating charge, invoice, or notification", async () => {
    const gateway = new CapturingGateway();
    const delivery = new InMemoryNotificationDelivery();
    const app = createApp({
      paymentGateway: gateway,
      notificationDelivery: delivery,
    });
    const customerId = await createCustomer(app);
    const first = await submitPayment(app, customerId, "workflow-replay");
    const replay = await submitPayment(app, customerId, "workflow-replay");

    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual(first.body);
    expect(gateway.requests).toHaveLength(1);
    expect(delivery.getDeliveredCount()).toBe(1);

    const invoices = await request(app).get(
      `/api/invoices?paymentId=${first.body.id}`,
    );
    expect(invoices.body).toHaveLength(1);
  });

  it("coalesces concurrent duplicate requests across the workflow", async () => {
    const gateway = new CapturingGateway();
    const delivery = new InMemoryNotificationDelivery();
    const app = createApp({
      paymentGateway: gateway,
      notificationDelivery: delivery,
    });
    const customerId = await createCustomer(app);

    const responses = await Promise.all([
      submitPayment(app, customerId, "workflow-concurrent"),
      submitPayment(app, customerId, "workflow-concurrent"),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 201,
    ]);
    expect(responses[0]?.body.id).toBe(responses[1]?.body.id);
    expect(gateway.requests).toHaveLength(1);
    expect(delivery.getDeliveredCount()).toBe(1);

    const invoices = await request(app).get(
      `/api/invoices?paymentId=${responses[0]?.body.id}`,
    );
    expect(invoices.body).toHaveLength(1);
  });

  it("preserves successful payment and resumes after invoice failure", async () => {
    const gateway = new CapturingGateway();
    const delivery = new InMemoryNotificationDelivery();
    const app = createApp({
      paymentGateway: gateway,
      invoiceRepository: new FailOnceInvoiceRepository(),
      notificationDelivery: delivery,
    });
    const customerId = await createCustomer(app);
    const first = await submitPayment(app, customerId, "invoice-recovery");
    const paymentId = gateway.requests[0]?.operationId;

    expect(first.status).toBe(503);
    expect(first.body.error.code).toBe("PAYMENT_FOLLOW_UP_INCOMPLETE");
    expect(paymentId).toBeDefined();

    const invoicesBeforeRetry = await request(app).get(
      `/api/invoices?paymentId=${paymentId}`,
    );
    expect(invoicesBeforeRetry.body).toEqual([]);

    const payment = await request(app).get(`/api/payments/${paymentId}`);
    expect(payment.status).toBe(200);
    expect(payment.body.status).toBe("SUCCEEDED");

    const replay = await submitPayment(app, customerId, "invoice-recovery");
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(paymentId);
    expect(gateway.requests).toHaveLength(1);
    expect(delivery.getDeliveredCount()).toBe(1);
  });

  it("preserves the invoice and resumes after notification failure without charging again", async () => {
    const gateway = new CapturingGateway();
    const delivery = new FailOnceNotificationDelivery();
    const app = createApp({
      paymentGateway: gateway,
      notificationDelivery: delivery,
    });
    const customerId = await createCustomer(app);
    const first = await submitPayment(app, customerId, "notification-recovery");
    const paymentId = gateway.requests[0]?.operationId;

    expect(first.status).toBe(503);
    expect(paymentId).toBeDefined();
    const paymentAfterFailure = await request(app).get(
      `/api/payments/${paymentId}`,
    );
    expect(paymentAfterFailure.status).toBe(200);
    expect(paymentAfterFailure.body.status).toBe("SUCCEEDED");

    const invoicesBeforeRetry = await request(app).get(
      `/api/invoices?paymentId=${paymentId}`,
    );
    expect(invoicesBeforeRetry.body).toHaveLength(1);

    const replay = await submitPayment(
      app,
      customerId,
      "notification-recovery",
    );
    expect(replay.status).toBe(200);
    expect(replay.body.status).toBe("SUCCEEDED");
    expect(gateway.requests).toHaveLength(1);
    expect(delivery.getDeliveredCount()).toBe(1);

    const invoicesAfterRetry = await request(app).get(
      `/api/invoices?paymentId=${paymentId}`,
    );
    expect(invoicesAfterRetry.body).toEqual(invoicesBeforeRetry.body);
  });

  it("returns 404 for missing invoices and does not expose manual generation", async () => {
    const app = createApp();
    const missingInvoice = await request(app).get(
      "/api/invoices/00000000-0000-4000-8000-000000000000",
    );
    const manualGeneration = await request(app)
      .post("/api/invoices")
      .send({ amount: 100 });

    expect(missingInvoice.status).toBe(404);
    expect(missingInvoice.body.error.code).toBe("INVOICE_NOT_FOUND");
    expect(manualGeneration.status).toBe(404);
  });
});
