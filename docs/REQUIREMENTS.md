# PayFlow requirements

## Purpose and scope

PayFlow is a small, reproducible demonstration backend for ChangeGuard AI code-change scenarios. It is a modular-monolith REST API, not a financial product. It must never process real financial transactions.

The application provides customer management, simulated payment processing, invoice generation for successful payments, simulated notification delivery, shared types/errors/retry utilities, and a payment workflow that coordinates these capabilities.

Use Node.js, TypeScript, Express, Zod, Jest, Supertest, ESLint, Prettier, and npm. Use one root `tsconfig.json` with strict TypeScript settings. Use in-memory storage; external databases and services are out of scope.

## Architecture boundaries

- Organize modules by business capability with clear ownership and dependencies.
- Keep controllers limited to HTTP concerns; put business rules in services.
- Separate persistence concerns from business logic.
- Use explicit function or constructor dependency injection where useful. Keep simulated external operations replaceable by deterministic test doubles.
- Use a small workflow component for cross-module payment orchestration.
- Avoid circular dependencies, global mutable application state, unnecessary abstractions, inheritance, frameworks, generic base repositories/services, and dependency-injection containers.
- Separate app construction from HTTP server startup.
- Keep code and tests small, direct, and maintainable.

## Business rules

- Represent money only as integer minor units; do not use floating-point currency arithmetic.
- Payment processing must be idempotent. Repeating a request for the same payment identity must not create another payment effect.
- Generate invoices only for successful payments, and prevent duplicate invoice generation for the same payment.
- Simulated payment and notification failures must be handled explicitly; no real providers or network calls are used.
- Payments with unresolved gateway outcomes remain pending in this MVP. A real system must reconcile those outcomes before treating them as final; background reconciliation is out of scope.
- Successful payments are not changed if invoice or notification work fails. Return a retryable HTTP 503 and resume downstream work on an identical payment replay without initiating another payment operation.
- Downstream recovery is synchronous and in-memory. Durable recovery in a production system requires persistent storage and stronger coordination.
- Validate external input at the application boundary. Do not leak internal stack traces in HTTP responses.

## API expectations

- Provide customer, payment and invoice read endpoints. `POST /api/payments` accepts a customer ID, positive safe integer minor-unit amount, and USD/EUR/SEK currency, with a required `Idempotency-Key` header. New operations return 201; identical replays return 200.
- The payment workflow creates an invoice and simulates a confirmation notification only after payment succeeds. Log each newly delivered notification record to server stdout; do not expose notification records through an API. Expose `GET /api/invoices/:id` and `GET /api/invoices?paymentId=...`; do not expose manual invoice generation.
- A downstream failure after a successful payment returns HTTP 503 with a stable error response. Retrying the identical request with the same idempotency key resumes incomplete invoice or notification work.
- Use consistent HTTP status codes and a consistent error response shape.
- Validate request data with Zod and reject invalid input with an appropriate client error.
- Keep route handlers/controllers thin and delegate behavior to services/workflow components.
- Customer and invoice collection endpoints return all matching records; pagination is not part of this demonstration.

## Testing and quality

- Write deterministic Jest tests, using Supertest for HTTP behavior and injected test doubles for simulated operations.
- Cover validation, success and failure behavior, payment idempotency, successful-payment invoice generation, duplicate-invoice prevention, and error responses.
- Tests must not contact real networks or financial services. Do not weaken existing tests to accommodate implementation.
- Apply strict TypeScript, ESLint, and Prettier. Do not use `any`, unsafe type assertions, or unnecessary non-null assertions.
- Report checks actually run and any failures after implementation tasks.

## Explicit exclusions

- Real financial transactions, real payment gateways, persistent/external databases, authentication, cloud infrastructure, message brokers, and external notification services.
- Production deployment, publishing, or infrastructure provisioning.
- Features beyond the demonstration scope unless agreed separately.

## Explicit recovery limitation

This demonstration retains payments, invoices, notification delivery records, and idempotency state only in application memory. A process restart can lose the state needed to resume a successful payment's downstream work. Production recovery would require persistent storage and stronger coordination. Unresolved payments still require reconciliation before being treated as final.
