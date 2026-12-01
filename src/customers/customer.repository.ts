import type { Customer } from "./customer.types";

export interface CustomerRepository {
  create(customer: Customer): Customer;
  findById(id: string): Customer | undefined;
  findByEmail(email: string): Customer | undefined;
  findAll(): Customer[];
}

export class InMemoryCustomerRepository implements CustomerRepository {
  private readonly customersById = new Map<string, Customer>();
  private readonly customerIdsByEmail = new Map<string, string>();

  create(customer: Customer): Customer {
    this.customersById.set(customer.id, customer);
    this.customerIdsByEmail.set(customer.email, customer.id);
    return customer;
  }

  findById(id: string): Customer | undefined {
    return this.customersById.get(id);
  }

  findByEmail(email: string): Customer | undefined {
    const customerId = this.customerIdsByEmail.get(email);
    return customerId === undefined
      ? undefined
      : this.customersById.get(customerId);
  }

  findAll(): Customer[] {
    return Array.from(this.customersById.values());
  }
}
