export type CurrencyCode = "USD" | "EUR" | "SEK";
export type MinorUnitAmount = number;

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = [
  "USD",
  "EUR",
  "SEK",
];

export type PaymentStatus = "PENDING" | "COMPLETED" | "FAILED";
