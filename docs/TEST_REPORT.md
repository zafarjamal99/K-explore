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
