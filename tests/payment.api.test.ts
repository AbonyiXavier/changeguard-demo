import request from "supertest";
import { z } from "zod";
import { createApp } from "../src/app";

const uuidSchema = z.uuid();
const paymentRequest = {
  amount: 12_500,
  currency: "SEK",
};

async function createCustomer(
  app: ReturnType<typeof createApp>,
): Promise<string> {
  const response = await request(app)
    .post("/api/customers")
    .send({ name: "Jane Doe", email: "jane@example.com" });

  return uuidSchema.parse(response.body.id);
}

describe("payment API", () => {
  it("creates a payment and retrieves it by ID", async () => {
    const app = createApp();
    const customerId = await createCustomer(app);
    const createdResponse = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "payment-operation-1")
      .send({ ...paymentRequest, customerId });

    expect(createdResponse.status).toBe(201);
    expect(createdResponse.body).toMatchObject({
      customerId,
      amount: 12_500,
      currency: "SEK",
      status: "SUCCEEDED",
      idempotencyKey: "payment-operation-1",
    });

    const retrievedResponse = await request(app).get(
      `/api/payments/${createdResponse.body.id}`,
    );
    expect(retrievedResponse.status).toBe(200);
    expect(retrievedResponse.body).toEqual(createdResponse.body);
  });

  it("accepts each supported currency", async () => {
    const app = createApp();
    const customerId = await createCustomer(app);

    for (const currency of ["USD", "EUR", "SEK"] as const) {
      const response = await request(app)
        .post("/api/payments")
        .set("Idempotency-Key", `payment-${currency}`)
        .send({ customerId, amount: 100, currency });

      expect(response.status).toBe(201);
      expect(response.body.currency).toBe(currency);
    }
  });

  it("returns the original payment for an identical idempotent replay", async () => {
    const app = createApp();
    const customerId = await createCustomer(app);
    const firstResponse = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "payment-operation-1")
      .send({ ...paymentRequest, customerId });
    const replayResponse = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "payment-operation-1")
      .send({ ...paymentRequest, customerId });

    expect(firstResponse.status).toBe(201);
    expect(replayResponse.status).toBe(200);
    expect(replayResponse.body).toEqual(firstResponse.body);
  });

  it("rejects idempotency key reuse with different details", async () => {
    const app = createApp();
    const customerId = await createCustomer(app);
    await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "payment-operation-1")
      .send({ ...paymentRequest, customerId });

    const response = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "payment-operation-1")
      .send({ ...paymentRequest, customerId, amount: 12_501 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("rejects invalid amounts, unsupported currencies, and malformed input", async () => {
    const app = createApp();
    const customerId = await createCustomer(app);
    const invalidPayloads = [
      { ...paymentRequest, customerId, amount: 0 },
      { ...paymentRequest, customerId, amount: 1.5 },
      { ...paymentRequest, customerId, amount: Number.MAX_SAFE_INTEGER + 1 },
      { ...paymentRequest, customerId, currency: "GBP" },
      { amount: 100, currency: "USD" },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post("/api/payments")
        .set("Idempotency-Key", "invalid-operation")
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("INVALID_REQUEST");
    }
  });

  it("requires a non-empty idempotency key no longer than 255 characters", async () => {
    const app = createApp();
    const customerId = await createCustomer(app);
    const payload = { ...paymentRequest, customerId };
    const missingHeader = await request(app)
      .post("/api/payments")
      .send(payload);
    const emptyHeader = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "   ")
      .send(payload);
    const longHeader = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "x".repeat(256))
      .send(payload);

    expect(missingHeader.status).toBe(400);
    expect(emptyHeader.status).toBe(400);
    expect(longHeader.status).toBe(400);
    expect(missingHeader.body.error.code).toBe("INVALID_IDEMPOTENCY_KEY");
  });

  it("requires an existing customer and returns 404 for a missing payment", async () => {
    const app = createApp();
    const missingCustomer = await request(app)
      .post("/api/payments")
      .set("Idempotency-Key", "payment-operation-1")
      .send({
        ...paymentRequest,
        customerId: "00000000-0000-4000-8000-000000000000",
      });
    const missingPayment = await request(app).get(
      "/api/payments/00000000-0000-4000-8000-000000000000",
    );

    expect(missingCustomer.status).toBe(404);
    expect(missingCustomer.body.error.code).toBe("CUSTOMER_NOT_FOUND");
    expect(missingPayment.status).toBe(404);
    expect(missingPayment.body.error.code).toBe("PAYMENT_NOT_FOUND");
  });
});
