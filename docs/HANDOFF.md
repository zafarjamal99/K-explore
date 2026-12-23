# Handoff

Branch `production-hardening` was created from GitHub main at `dea1207`. Read AGENTS.md, PROJECT_STATE.md, ROADMAP.md and TEST_REPORT.md. Use `git log --oneline -5` and `git status --short --branch` before continuing.

Milestone 0 is `c1c95dc`. Milestone 1 is `79d8f97`. Milestone 2's checkpoint is identifiable by `feat: secure authentication and role-based authorization`.

Begin milestone 3 in server/src/routes/api.routes.ts, src/App.tsx and src/components/MultiDomainDirectory.tsx. Add public catalogue reads and organizer-scoped event management using the existing event, tier, organizer membership and venue models. Connect the existing directory to those APIs and test published-only reads and cross-organizer access. For browser mutations, use credentials and the CSRF header documented in server/README.md. Wire transactional email during milestone 7 to enable verification and recovery.

The deployed Vercel site currently serves the SPA at /api/health. No production databases, payment credentials or hosting permissions have been verified.
