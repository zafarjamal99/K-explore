# Production hardening roadmap

| Milestone | Priority and dependency | Status |
| --- | --- | --- |
| 0. Baseline and continuity | P0, first | Complete in c1c95dc |
| 1. PostgreSQL foundation | P0, M0 | Implemented and verified locally |
| 2. Authentication and authorization | P0, M1 | Core backend implemented and tested. Email features await provider integration |
| 3. Discovery and organizer CMS | P0, M1–2 | WIP. Catalogue, organizer editing, publication, cancellation and assigned/GA tier creation implemented. Artist/media management remains |
| 4. Transactional booking | P0, M1–3 | Holds, expiration, race protection, pricing and order history verified. Confirmed-order refunds depend on M5 |
| 5. Verified payments and refunds | P0, M4 and Razorpay test credentials for sandbox verification | Next |
| 6. Tickets and check-in | P0, M2 and M4–5 | Pending |
| 7. Dashboard and communications | P1, M2 and M4–6 | Pending |
| 8. Streaming, chat and playback | P1, M1–3 and authorized media | Pending |
| 9. Isolated demo | P1, M1–8 and sandbox configuration | Pending |
| 10. Accessibility and performance | P1, M3–9 | Pending |
| 11. Workflow QA and CI | P0, incrementally with M1–10 | Pending |
| 12. Deployment and operations | P0, M1–11 and hosting access for deployment | Pending |

Prioritize access control on the existing API as soon as persistent storage lands. Keep privileged routes unavailable until their authorization is in place.
