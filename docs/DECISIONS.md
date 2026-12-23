# Engineering decisions

- Keep the React/Vite application and Express modular monolith. Evolve the existing Prisma schema against PostgreSQL and carry demo fixtures forward.
- Preserve stable editor and browser workflows as features move to APIs. Remove simulated success states when replacing their underlying workflows.
- Use a source-controlled OpenAPI contract. Treat the initial contract as a baseline inventory until live behavior and security requirements are implemented.
- Require independent demo and live databases and provider configurations. Provisioning and deployment require access to the respective service.
- Use exact decimals for inquiry budgets and integer minor units for transactional prices. Keep an event-scoped seat claim unique in PostgreSQL. Booking services still need to enforce capacity and manage hold expiry in transactions.
- Disable privileged routes until authorization is available. Return receipt identifiers for public form submissions and keep contact details in the database.
- Treat demo imports as insert-only. Preserve editorial fixtures in the source tree and clear unverified links from the database projections.
- Use opaque database-backed sessions, with Secure HttpOnly cookies in production. Use a same-origin proxy or same-site API host. A custom mutation header and an exact origin allowlist protect browser writes. Use Node scrypt with bounded concurrency for password storage.
- Read catalogue pages and availability from one repeatable-read database snapshot. Public details exclude unpublished, cancelled and archived events. The organizer API scopes reads and writes to assigned organizations. Keep timer-based checkout inaccessible from the connected directory during the transaction and payment work.
- Serialize hold creation, release and expiry by locking the event row in PostgreSQL. Use an additional unique event/seat claim and a user-scoped idempotency key. Freeze tier unit price and selected seat labels on the order item.
