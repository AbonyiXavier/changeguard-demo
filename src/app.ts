import express, { type Request, type Response } from "express";
import { createCustomerRoutes } from "./customers/customer.routes";
import { InMemoryCustomerRepository } from "./customers/customer.repository";
import { CustomerService } from "./customers/customer.service";
import { createInvoiceRoutes } from "./invoices/invoice.routes";
import {
  InMemoryInvoiceRepository,
  type InvoiceRepository,
} from "./invoices/invoice.repository";
import { InvoiceService } from "./invoices/invoice.service";
import {
  InMemoryNotificationDelivery,
  type NotificationDelivery,
} from "./notifications/notification.delivery";
import { NotificationService } from "./notifications/notification.service";
import { InMemoryPaymentGateway } from "./payments/payment.gateway";
import type { PaymentGateway } from "./payments/payment.gateway";
import { createPaymentRoutes } from "./payments/payment.routes";
import { InMemoryPaymentRepository } from "./payments/payment.repository";
import { PaymentService } from "./payments/payment.service";
import { PaymentWorkflow } from "./workflows/payment.workflow";
import { handleApplicationError } from "./shared/error-handler";
import { NotFoundError } from "./shared/errors";

export interface AppDependencies {
  paymentGateway?: PaymentGateway;
  invoiceRepository?: InvoiceRepository;
  notificationDelivery?: NotificationDelivery;
}

export function createApp(dependencies: AppDependencies = {}): express.Express {
  const app = express();

  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_request: Request, response: Response) => {
    response.status(200).json({ status: "ok" });
  });

  const customerRepository = new InMemoryCustomerRepository();
  const customerService = new CustomerService(customerRepository);
  app.use("/api/customers", createCustomerRoutes(customerService));

  const paymentRepository = new InMemoryPaymentRepository();
  const paymentGateway =
    dependencies.paymentGateway ?? new InMemoryPaymentGateway();
  const paymentService = new PaymentService(
    paymentRepository,
    customerService,
    paymentGateway,
  );
  const invoiceRepository =
    dependencies.invoiceRepository ?? new InMemoryInvoiceRepository();
  const invoiceService = new InvoiceService(invoiceRepository);
  const notificationDelivery =
    dependencies.notificationDelivery ?? new InMemoryNotificationDelivery();
  const notificationService = new NotificationService(
    customerService,
    notificationDelivery,
  );
  const paymentWorkflow = new PaymentWorkflow(
    paymentService,
    invoiceService,
    notificationService,
  );

  app.use("/api/payments", createPaymentRoutes(paymentWorkflow));
  app.use("/api/invoices", createInvoiceRoutes(invoiceService));

  app.use((_request, _response, next) => {
    next(new NotFoundError("NOT_FOUND", "Route not found"));
  });

  app.use(handleApplicationError);

  return app;
}
