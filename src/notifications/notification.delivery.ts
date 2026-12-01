import type { NotificationRecord } from "./notification.types";

export type NotificationLogger = (notification: NotificationRecord) => void;

export interface NotificationDelivery {
  findByIdentifier(identifier: string): NotificationRecord | undefined;
  deliver(
    identifier: string,
    notification: NotificationRecord,
  ): Promise<NotificationRecord>;
}

export class InMemoryNotificationDelivery implements NotificationDelivery {
  private readonly deliveredByIdentifier = new Map<
    string,
    NotificationRecord
  >();

  constructor(
    private readonly logNotification: NotificationLogger = (notification) => {
      process.stdout.write(
        `Simulated notification delivered: ${JSON.stringify(notification)}\n`,
      );
    },
  ) {}

  findByIdentifier(identifier: string): NotificationRecord | undefined {
    return this.deliveredByIdentifier.get(identifier);
  }

  async deliver(
    identifier: string,
    notification: NotificationRecord,
  ): Promise<NotificationRecord> {
    const existing = this.findByIdentifier(identifier);
    if (existing !== undefined) {
      return existing;
    }

    this.deliveredByIdentifier.set(identifier, notification);
    this.logNotification(notification);
    return notification;
  }

  getDeliveredCount(): number {
    return this.deliveredByIdentifier.size;
  }
}
