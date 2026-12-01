import { randomUUID } from "node:crypto";
import { InMemoryCustomerRepository } from "../src/customers/customer.repository";
import { CustomerService } from "../src/customers/customer.service";
import { ConflictError, NotFoundError } from "../src/shared/errors";

describe("CustomerService", () => {
  let repository: InMemoryCustomerRepository;
  let service: CustomerService;

  beforeEach(() => {
    repository = new InMemoryCustomerRepository();
    service = new CustomerService(repository);
  });

  it("creates customers with server-generated identifiers and timestamps", () => {
    const customer = service.create({
      name: "Jane Doe",
      email: "jane@example.com",
    });

    expect(customer).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
    });
    expect(customer.id).toEqual(expect.stringMatching(/^[0-9a-f-]{36}$/i));
    expect(new Date(customer.createdAt).toISOString()).toBe(customer.createdAt);
  });

  it("rejects duplicate email addresses", () => {
    service.create({ name: "Jane Doe", email: "jane@example.com" });

    expect(() =>
      service.create({ name: "Another Jane", email: "jane@example.com" }),
    ).toThrow(ConflictError);
  });

  it("retrieves and lists customers", () => {
    const createdCustomer = service.create({
      name: "Jane Doe",
      email: "jane@example.com",
    });
    const customer = repository.findAll()[0];

    expect(customer).toBeDefined();
    if (customer === undefined) {
      throw new Error("Customer creation did not persist the customer");
    }

    expect(service.getById(createdCustomer.id)).toEqual(customer);
    expect(service.getAll()).toContainEqual(customer);
  });

  it("reports missing customers", () => {
    expect(() => service.getById(randomUUID())).toThrow(NotFoundError);
  });
});
