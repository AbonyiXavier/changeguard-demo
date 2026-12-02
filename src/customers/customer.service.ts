import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "../shared/errors";
import type { CustomerRepository } from "./customer.repository";
import type { Customer, NewCustomer } from "./customer.types";

export class CustomerService {
  constructor(private readonly customerRepository: CustomerRepository) {}

  create(input: NewCustomer): Customer {
    if (this.customerRepository.findByEmail(input.email) !== undefined) {
      throw new ConflictError(
        "CUSTOMER_EMAIL_ALREADY_EXISTS",
        "A customer with this email already exists",
      );
    }

    const customer: Customer = {
      id: randomUUID(),
      name: input.name,
      email: input.email,
      createdAt: new Date().toISOString(),
    };

    return this.customerRepository.create(customer);
  }

  getById(id: string): Customer {
    const customer = this.customerRepository.findById(id);

    if (customer === undefined) {
      throw new NotFoundError("CUSTOMER_NOT_FOUND", "Customer not found");
    }

    return customer;
  }

  getAll(): Customer[] {
    return this.customerRepository
      .findAll()
      .sort((first, second) =>
        first.name < second.name ? -1 : first.name > second.name ? 1 : 0,
      );
  }
}
