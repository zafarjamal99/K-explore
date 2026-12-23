# K-Explore engineering instructions

- Read docs/HANDOFF.md and docs/ROADMAP.md, then inspect Git status and recent history before resuming.
- Keep changes on production-hardening or a successor feature branch. Preserve the React editorial interface, responsive layouts, themes and synthetic source data.
- Use the Express modular monolith, PostgreSQL, Prisma and Zod. Keep docs/api/openapi.yaml aligned with the routes.
- Enforce permissions and inventory invariants in the backend. Keep prices in minor units or exact decimals and business records out of browser storage.
- Keep demo data and test payment credentials isolated from production. Never commit secrets or private records.
- Review diff and status, run relevant builds and tests, then update project state, test report, roadmap and handoff at each milestone and after roughly 20–30 minutes of substantial work. Commit each checkpoint, including clearly marked WIP when necessary.
- Publish only the authorized feature branch when authenticated access is available. Never force-push or provision paid services without authorization.
