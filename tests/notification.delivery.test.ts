import { InMemoryNotificationDelivery } from "../src/notifications/notification.delivery";
import type { NotificationRecord } from "../src/notifications/notification.types";

describe("InMemoryNotificationDelivery", () => {
  it("writes the new notification record to stdout by default", async () => {
    const stdoutWrite = jest.spyOn(process.stdout, "write");
    const delivery = new InMemoryNotificationDelivery();
    const notification: NotificationRecord = {
      id: "notification-id",
      customerId: "customer-id",
      paymentId: "payment-id",
      invoiceId: "invoice-id",
      recipient: "jane@example.com",
      type: "PAYMENT_CONFIRMATION",
      createdAt: "2026-12-01T10:00:00.000Z",
    };

    try {
      await delivery.deliver("payment-id:PAYMENT_CONFIRMATION", notification);

      expect(stdoutWrite).toHaveBeenCalledWith(
        `Simulated notification delivered: ${JSON.stringify(notification)}\n`,
      );
    } finally {
      stdoutWrite.mockRestore();
    }
  });

  it("logs a new notification once and returns the existing record for replays", async () => {
    const loggedRecords: NotificationRecord[] = [];
    const delivery = new InMemoryNotificationDelivery((notification) => {
      loggedRecords.push(notification);
    });
    const notification: NotificationRecord = {
      id: "notification-id",
      customerId: "customer-id",
      paymentId: "payment-id",
      invoiceId: "invoice-id",
      recipient: "jane@example.com",
      type: "PAYMENT_CONFIRMATION",
      createdAt: "2026-12-01T10:00:00.000Z",
    };

    const first = await delivery.deliver(
      "payment-id:PAYMENT_CONFIRMATION",
      notification,
    );
    const replay = await delivery.deliver("payment-id:PAYMENT_CONFIRMATION", {
      ...notification,
      id: "another-notification-id",
    });

    expect(first).toEqual(notification);
    expect(replay).toEqual(notification);
    expect(loggedRecords).toEqual([notification]);
    expect(delivery.getDeliveredCount()).toBe(1);
  });
});
