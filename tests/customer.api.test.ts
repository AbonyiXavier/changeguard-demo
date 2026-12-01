import request from "supertest";
import { createApp } from "../src/app";

describe("customer API", () => {
  it("creates a customer with trimmed name and normalised email", async () => {
    const response = await request(createApp())
      .post("/api/customers")
      .send({ name: "  Jane Doe  ", email: "  JANE@EXAMPLE.COM  " });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
    });
    expect(response.body).toHaveProperty("id");
    expect(response.body).toHaveProperty("createdAt");
    expect(response.body).not.toHaveProperty("password");
  });

  it("trims email whitespace before validating its format", async () => {
    const response = await request(createApp())
      .post("/api/customers")
      .send({ name: "Jane Doe", email: " jane@example.com " });

    expect(response.status).toBe(201);
    expect(response.body.email).toBe("jane@example.com");
  });

  it("rejects an invalid payload and server-managed fields", async () => {
    const app = createApp();
    const invalidPayloads = [
      { name: "   ", email: "jane@example.com" },
      { name: "Jane Doe", email: "not-an-email" },
      {
        name: "Jane Doe",
        email: "jane@example.com",
        id: "caller-controlled-id",
      },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app).post("/api/customers").send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("INVALID_REQUEST");
    }
  });

  it("returns 413 with a safe error when a JSON body exceeds the limit", async () => {
    const response = await request(createApp())
      .post("/api/customers")
      .send({ name: "x".repeat(110 * 1024), email: "jane@example.com" });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the 100kb limit",
      },
    });
    expect(response.text).not.toContain("stack");
  });

  it("returns a safe client error for malformed JSON", async () => {
    const response = await request(createApp())
      .post("/api/customers")
      .set("Content-Type", "application/json")
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "INVALID_JSON",
        message: "Request body must be valid JSON",
      },
    });
  });

  it("rejects duplicate email addresses with a conflict", async () => {
    const app = createApp();
    const payload = { name: "Jane Doe", email: "jane@example.com" };

    expect(
      (await request(app).post("/api/customers").send(payload)).status,
    ).toBe(201);

    const response = await request(app)
      .post("/api/customers")
      .send({ ...payload, email: " JANE@EXAMPLE.COM " });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "CUSTOMER_EMAIL_ALREADY_EXISTS",
        message: "A customer with this email already exists",
      },
    });
  });

  it("retrieves customers and returns a safe 404 for missing IDs", async () => {
    const app = createApp();
    const createdResponse = await request(app)
      .post("/api/customers")
      .send({ name: "Jane Doe", email: "jane@example.com" });

    const foundResponse = await request(app).get(
      `/api/customers/${createdResponse.body.id}`,
    );
    expect(foundResponse.status).toBe(200);
    expect(foundResponse.body).toEqual(createdResponse.body);

    const missingResponse = await request(app).get(
      "/api/customers/00000000-0000-4000-8000-000000000000",
    );
    expect(missingResponse.status).toBe(404);
    expect(missingResponse.body).toEqual({
      error: {
        code: "CUSTOMER_NOT_FOUND",
        message: "Customer not found",
      },
    });
  });

  it("lists customers", async () => {
    const app = createApp();
    await request(app)
      .post("/api/customers")
      .send({ name: "Jane Doe", email: "jane@example.com" });

    const response = await request(app).get("/api/customers");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({ name: "Jane Doe" });
  });

  it("isolates customers between application instances", async () => {
    const firstApp = createApp();
    const secondApp = createApp();

    await request(firstApp)
      .post("/api/customers")
      .send({ name: "Jane Doe", email: "jane@example.com" });

    const firstList = await request(firstApp).get("/api/customers");
    const secondList = await request(secondApp).get("/api/customers");

    expect(firstList.body).toHaveLength(1);
    expect(secondList.body).toEqual([]);
  });
});
