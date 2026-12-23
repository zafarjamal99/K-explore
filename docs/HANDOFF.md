# Handoff

Branch `production-hardening` was created from GitHub main at `dea1207`. Read AGENTS.md, PROJECT_STATE.md, ROADMAP.md and TEST_REPORT.md. Use `git log --oneline -5` and `git status --short --branch` before continuing.

Milestone 0 is `c1c95dc`. Milestone 1 is identifiable by `feat: implement persistent PostgreSQL backend foundation`.

Begin milestone 2 in server/src/app.ts and server/src/routes/api.routes.ts. The PostgreSQL migration includes user, session, organizer membership and event staff models. Introduce session authentication, authorization, strict origin rules and regression tests. Restore tour creation and inquiry administration only behind the correct backend permissions. Reuse server/tests/database.test.cjs and the seed instructions in server/README.md.

The deployed Vercel site currently serves the SPA at /api/health. No production databases, payment credentials or hosting permissions have been verified.
