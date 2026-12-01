import type { Invoice } from "./invoice.types";

export interface InvoiceRepository {
  create(invoice: Invoice): Invoice;
  findById(id: string): Invoice | undefined;
  findByPaymentId(paymentId: string): Invoice | undefined;
}

export class InMemoryInvoiceRepository implements InvoiceRepository {
  private readonly invoicesById = new Map<string, Invoice>();
  private readonly invoiceIdsByPaymentId = new Map<string, string>();

  create(invoice: Invoice): Invoice {
    const existing = this.findByPaymentId(invoice.paymentId);
    if (existing !== undefined) {
      return existing;
    }

    this.invoicesById.set(invoice.id, invoice);
    this.invoiceIdsByPaymentId.set(invoice.paymentId, invoice.id);
    return invoice;
  }

  findById(id: string): Invoice | undefined {
    return this.invoicesById.get(id);
  }

  findByPaymentId(paymentId: string): Invoice | undefined {
    const invoiceId = this.invoiceIdsByPaymentId.get(paymentId);
    return invoiceId === undefined
      ? undefined
      : this.invoicesById.get(invoiceId);
  }
}
