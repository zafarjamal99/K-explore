# Handoff

Branch `production-hardening` was created from GitHub main at `dea1207`. Read AGENTS.md, PROJECT_STATE.md, ROADMAP.md and TEST_REPORT.md. Use `git log --oneline -5` and `git status --short --branch` before continuing.

Milestone 0 is `c1c95dc`, milestone 1 is `79d8f97`, milestone 2 is `a1ea36e`, and milestone 3 WIP is `b140c3e`. Find the milestone 4 checkpoint by `feat: implement transactional booking and seat inventory`.

The connected directory, account dialog, forms, organizer console and reservation UI are implemented. Continue in server/src/services/booking.ts and src/components/ReservationDialog.tsx with the verified payment and ticket lifecycle. All capture, expiry, cancellation and refund-driven inventory transitions must share the event lock. Keep live payment unavailable for synthetic listings. The remaining milestone 3 content CMS and milestone 7 email work are independent of provider onboarding.

The deployed Vercel site currently serves the SPA at /api/health. No production databases, payment credentials or hosting permissions have been verified.
