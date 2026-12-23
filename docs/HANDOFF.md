# Handoff

Branch `production-hardening` was created from GitHub main at `dea1207`. Read AGENTS.md, PROJECT_STATE.md, ROADMAP.md and TEST_REPORT.md. Use `git log --oneline -5` and `git status --short --branch` before continuing.

Milestone 0 is `c1c95dc`, milestone 1 is `79d8f97`, and milestone 2 is `a1ea36e`. The milestone 3 WIP checkpoint is identifiable by `feat: connect dynamic event catalogue and organizer CMS`.

The connected directory, account dialog, forms and organizer console are implemented. The connected directory has online checkout disabled. Continue with transactional reservations in server/src/services, using the Order, OrderItem, SeatHold and SeatClaim models. Add venue-specific seat configuration and connect checkout only after validating that concurrent claims and retries are safe. Complete the artist, album, tour, media and blog editing workflows for milestone 3. Wire transactional email during milestone 7 to enable verification and recovery.

The deployed Vercel site currently serves the SPA at /api/health. No production databases, payment credentials or hosting permissions have been verified.
