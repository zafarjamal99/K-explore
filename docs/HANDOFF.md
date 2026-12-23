# Handoff

Branch `production-hardening` was created from GitHub main at `dea1207`. Read AGENTS.md, PROJECT_STATE.md, ROADMAP.md and TEST_REPORT.md. Use `git log --oneline -5` and `git status --short --branch` before continuing.

Milestone 0 checkpoint is identifiable by `chore: establish production audit and agent handoff workflow`. Checkpoint hashes are recorded in the Git history. The commit that contains this handoff cannot embed its own hash.

Begin milestone 1 in server/prisma/schema.prisma, server/src/app.ts and the existing controllers. Baseline has no migration history. Add a versioned initialization migration, database readiness, persistent controllers and a guarded seed path. Verify a clean PostgreSQL migrate and seed plus API behavior before checkpointing. Do not expose the admin reads or writes until access control is enforced.

The deployed Vercel site currently serves the SPA at /api/health. No production databases, payment credentials or hosting permissions have been verified.
