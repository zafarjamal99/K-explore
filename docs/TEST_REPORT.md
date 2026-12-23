# Test report

## Milestone 0

Baseline: dea1207. Host runtime: Node 26.15.0 and npm 11.21.3.

- Root `npm ci --no-audit --no-fund` passed.
- Server `npm install --no-package-lock --no-audit --no-fund` passed. Prisma lifecycle scripts were skipped by the host npm default. The baseline does not import the generated client.
- Existing Vercel /api/health returned HTTP 200 and Content-Type text/html.
- The baseline contains no backend test script.
- Root `npm run build` passed, including TypeScript checking. The main JavaScript bundle was 443.25 kB (121.64 kB gzip).
- Root `npm test` passed all 49 tests in 8 files. All existing integration tests exercise the browser and simulated workflows.
- Server `npm run build` passed.

## Milestone 1

- Root `npm run build` and `npm test` passed. All 49 baseline tests passed.
- Server `npm run prisma:generate` and `npm run build` passed.
- PostgreSQL 16 accepted `npm run prisma:deploy` on a new database. `prisma migrate status` confirmed the schema was current.
- `npm run seed:demo` passed twice. The API and database test passed with ten events across the four domains, persistent contact and inquiry rows after closing and reopening the HTTP server, exact monetary storage, and disabled inquiry administration.
- No deployment or hosted database was changed.

## Milestone 2

- Server `npm run build` and `npm run test:db` passed. The PostgreSQL suite verified registration, credential checks, hashed password and session storage, rotation, logout, expiry, safe profile fields, unauthorized and customer denial, cross-origin write rejection, administrator mutations and audit logging.
- Verification and recovery still require a transactional email integration. Browser login wiring is pending.

## Milestone 3 work in progress

- Frontend build and all 50 Vitest tests passed. API-backed tests exercise domain switching, filtering, event details, saved events, account gating, real form responses and failure when the API returns HTML.
- Backend build and all 3 PostgreSQL integration tests passed. The catalogue test verifies ownership isolation, draft exclusion, scheduled publication, availability, filtering and cancellation.
- No payment, funded reservation or provider-hosted environment was exercised.

## Milestone 4

- Frontend build and all 50 Vitest tests passed. Backend build and all four PostgreSQL integration tests passed.
- PostgreSQL applied the order seat label migration. Concurrent attempts for one assigned seat produced one success and one conflict. Two competing general admission requests stayed within tier capacity. The tests also verified price calculation, order isolation, idempotent replay, seat release and rebooking after expiry.
- Payment and ticket issuance remain unavailable in the reservation UI.
