# PayFlow

PayFlow is a small, in-memory REST API that demonstrates customer management and a simulated payment-to-invoice-to-notification workflow. It exists as a reproducible application repository for ChangeGuard AI evaluation scenarios. **PayFlow does not process real money and must never be connected to real payment credentials or providers.**

## Architecture

PayFlow is a modular monolith. Business capabilities live in focused modules under `src/`:

- `customers/` owns customer types, in-memory persistence, business rules and HTTP routes.
- `payments/` owns payment validation, idempotency, state and a replaceable simulated gateway.
- `invoices/` owns invoice persistence, generation rules and read-only HTTP routes.
- `notifications/` simulates confirmation delivery and retains in-memory delivery records.
- `workflows/` coordinates payment, invoice and notification services.
- `shared/` contains common errors, payment contracts and bounded retry behavior.

`src/app.ts` constructs an Express application and its instance-scoped dependencies. `src/server.ts` starts the HTTP listener. Controllers handle boundary validation and HTTP responses; services contain business rules and do not depend on Express.

## Technology

- Node.js 24 LTS and npm 11 or compatible
- TypeScript with strict checking
- Express 5 and Zod 4
- Jest 30, `ts-jest`, and Supertest
- ESLint 10 with TypeScript support and Prettier 3

## Setup

Install the declared dependencies:

```sh
npm install
```

Run the development server:

```sh
npm run dev
```

The server listens on port `3000` by default. Set `PORT` to an integer from `1` to `65535` to use another port.

Build and run the compiled application:

```sh
npm run build
npm start
```

## npm scripts

| Script                  | Purpose                                                |
| ----------------------- | ------------------------------------------------------ |
| `npm run dev`           | Run the TypeScript server with watch mode.             |
| `npm run build`         | Compile the application and tests.                     |
| `npm start`             | Start the compiled server in `dist/`.                  |
| `npm run typecheck`     | Run strict TypeScript checking without emitting files. |
| `npm test`              | Run the Jest unit and integration suites.              |
| `npm run test:coverage` | Run tests and print coverage results.                  |
| `npm run lint`          | Run ESLint.                                            |
| `npm run format`        | Format project files with Prettier.                    |
| `npm run format:check`  | Verify Prettier formatting without changing files.     |

## API

All request and response bodies use JSON. JSON request bodies are limited to 100 KB. Errors use this shape:

```json
{
  "error": {
    "code": "CUSTOMER_NOT_FOUND",
    "message": "Customer not found"
  }
}
```

| Method and path                          | Description                            |
| ---------------------------------------- | -------------------------------------- |
| `GET /health`                            | Health check.                          |
| `POST /api/customers`                    | Create a customer.                     |
| `GET /api/customers`                     | List customers.                        |
| `GET /api/customers/:id`                 | Retrieve a customer.                   |
| `POST /api/payments`                     | Process or replay a simulated payment. |
| `GET /api/payments/:id`                  | Retrieve a payment.                    |
| `GET /api/invoices/:id`                  | Retrieve an invoice.                   |
| `GET /api/invoices?paymentId=:paymentId` | List invoices for a payment.           |

There is no public notification endpoint or manual invoice-generation endpoint.

### Create a customer

```sh
curl -X POST http://localhost:3000/api/customers \
  -H 'Content-Type: application/json' \
  -d '{"name":"Jane Doe","email":"jane@example.com"}'
```

The server trims the name and normalizes the email to lowercase. Customer emails are unique within one running application instance.

### Create a payment

```sh
curl -X POST http://localhost:3000/api/payments \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: order-123-payment-1' \
  -d '{"customerId":"CUSTOMER_UUID","amount":12500,"currency":"SEK"}'
```

Amounts are positive safe integers in minor units; `12500` SEK represents 125.00 SEK. Supported currencies are USD, EUR and SEK. A new accepted operation returns HTTP 201. The payment response contains its payment ID, which is used to retrieve its invoice:

```sh
curl 'http://localhost:3000/api/invoices?paymentId=PAYMENT_UUID'
```

The invoice response includes the invoice ID and payment-derived amount, currency and customer ID. A valid payment ID with no invoice returns HTTP 200 and an empty array.

## Payment workflow and idempotency

The default in-memory gateway deterministically succeeds and never makes network calls. Tests can inject deterministic declines, transient failures and ambiguous outcomes. A definitive decline is terminal and produces a `FAILED` payment. Unknown or exhausted transient outcomes remain `PENDING`.

Payment idempotency keys are scoped to a customer. Repeating the same key with the same amount and currency returns the existing payment with HTTP 200. Reusing the key with different payment details returns HTTP 409. Concurrent duplicate requests within one process share the same gateway operation. The payment UUID is also the stable gateway operation ID.

Only a `SUCCEEDED` payment proceeds to invoice creation and confirmation delivery. The invoice repository enforces one invoice per payment; notification confirmations are deduplicated by payment ID and notification type. Each newly delivered simulated confirmation is written as JSON to server stdout, including its recipient email. Replays do not log a second delivery.

The gateway retries only explicitly classified transient errors, for at most three attempts, using the same operation ID. A definitive decline is never retried. If the gateway outcome remains ambiguous, the payment stays pending; this MVP has no reconciliation worker.

If invoice generation or notification delivery fails after payment succeeds, the payment remains `SUCCEEDED` and the API returns HTTP 503 with code `PAYMENT_FOLLOW_UP_INCOMPLETE`. Retry the identical payment request with the same idempotency key to resume downstream work; the gateway is not called again.

## Error handling

- HTTP 400: invalid input, malformed JSON, or invalid identifiers.
- HTTP 404: unknown route or requested customer, payment or invoice.
- HTTP 409: duplicate customer email or conflicting idempotency-key reuse.
- HTTP 413: JSON request body exceeds 100 KB.
- HTTP 503: downstream invoice or notification work is incomplete after payment success; retry with the same key.
- HTTP 500: unexpected errors, with no stack trace or internal details in the response.

## Storage and safety limits

All customers, payments, invoices, gateway operation results, idempotency state and simulated delivery records live in memory. Each `createApp()` call creates fresh default stores; deliberately reusing an injected dependency across app factories also reuses that dependency's state. Restarting the process loses in-memory state. If the process stops after a successful payment but before downstream work completes, this MVP cannot recover that state. Durable production recovery would require persistent storage and stronger coordination. Unresolved payments require reconciliation before being treated as final.

PayFlow has no authentication and is not suitable for deployment as a financial service. It has no real payment gateway, card handling, external database, email provider, SMS provider or other external service. Use demonstration data only, especially because simulated notification records include recipient emails in terminal output.
