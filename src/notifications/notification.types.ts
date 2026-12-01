export type NotificationType = "PAYMENT_CONFIRMATION";

export interface NotificationRecord {
  id: string;
  customerId: string;
  paymentId: string;
  invoiceId: string;
  recipient: string;
  type: NotificationType;
  createdAt: string;
}
