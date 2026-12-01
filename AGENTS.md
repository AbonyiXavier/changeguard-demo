# Engineering instructions

PayFlow is a small, in-memory fintech demonstration API. Preserve its modular-monolith structure and keep implementation understandable and proportionate to the requirements in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

## Implementation

- Use TypeScript with strict compiler settings and the specified Node.js/Express stack.
- Organize code by business capability. Keep HTTP controllers thin, business rules in services, storage concerns behind focused persistence modules, and cross-capability coordination in the payment workflow.
- Use explicit dependencies and deterministic substitutes for simulated external operations. Avoid global mutable state, circular dependencies, generic frameworks, unnecessary abstractions and barrel files.
- Validate untrusted input at the HTTP boundary with Zod. Return consistent errors without exposing stack traces.
- Store monetary values as integer minor units. Keep payment processing idempotent and invoice creation duplicate-safe.
- Never connect to a real payment, database, or notification provider. PayFlow must not process real transactions.

## Quality and scope

- Add deterministic Jest/Supertest tests for behavior and failure paths; do not make real network requests or weaken existing tests.
- Use ESLint and Prettier conventions configured by the project. Keep the root `tsconfig.json` as the single TypeScript configuration.
- Keep application construction separate from starting the HTTP server.
- Do not add dependencies, application code, infrastructure, or features outside the agreed requirements without a clear need. Do not commit, push, publish, or modify unrelated files unless explicitly requested.
- Before implementation, inspect relevant code and documentation. After implementation, run relevant checks and report their actual outcomes, changed files, and remaining limitations.

## Comments

Prefer clear names, types, and simple control flow. Comment only to explain non-obvious business rules, safety constraints, architectural boundaries, deliberate trade-offs, or surprising behavior. Avoid redundant JSDoc.
