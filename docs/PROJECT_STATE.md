# Project state

## Reservation checkpoint

Signed-in customers can reserve general admission inventory or select a configured seat, retrieve their own orders across devices, and cancel a pending hold. The API fixes the price from the stored tier and caps holds at ten minutes or the event start, whichever comes first. Pending reservations never claim payment or ticket issuance. Expiration is enforced during reservations, exposed on reads, and cleaned up by the server every minute.

Organizers can create an assigned seating tier in a draft event using seat rows that belong to the venue. Buyers see real seat availability. PostgreSQL event row locks serialize inventory mutations, with an event/seat uniqueness constraint as a second guard. Tickets and confirmed-order refunds depend on the next milestones.

## Connected catalogue and organizer checkpoint

The browser uses the PostgreSQL catalogue for all four event domains, public event details, city and category filters, search, ordering and pagination. The existing directory displays honest loading, empty and error states and labels synthetic events. Legacy timer-based multi-domain checkout is unreachable from the connected directory. Browser sign-in, registration, logout and profile updates use the backend session API. The contact and inquiry forms confirm that a submission was recorded after receiving a server response.

The organizer console supports ownership-scoped event listing, creation and edits, venues, general admission tier creation, publishing and scheduling, unpublishing, cancellation and archival. Administrators can create an organizer for an existing account and review inquiries. The legacy artist and media sections and tour RSVP remain outside this connection. Assigned seating, tier updates, content management, reservation checkout, synchronized favorites and ticket history are pending.

For local browser development run the backend on port 5000 and run the root Vite development server. Vite proxies /api locally. For hosting, use an HTTPS same-origin proxy or set VITE_API_BASE_URL to the API's /api URL on a same-site host.

## Account security checkpoint

The API supports customer registration, login, logout, account reads and name changes. Sessions are persisted as token digests and checked for expiration and revocation on every authenticated call. Production issues Secure HttpOnly cookies. API writes verify the browser origin and require a custom CSRF header. CORS uses an exact origin allowlist. Inquiry management and tour creation require ADMIN or SUPER_ADMIN and record admin changes in the audit log.

The browser still uses its legacy account and admin interfaces. Email verification and recovery require provider integration. Organizer and check-in resource authorization will use organizer membership and event staff assignments as their routes are implemented.

## PostgreSQL foundation checkpoint

The Express API uses Prisma for public artist, tour, media, streaming schedule and form routes. /health checks process liveness and /ready queries the migrated event table. The frontend remains on baseline data flows.

The first migration creates the platform schema, including inventory, order, payment, ticket, check-in and audit models. These models are storage foundations. The application workflows and concurrency guarantees will be verified in their respective milestones.

The demo seed imports the current editorial artist and four-domain fixtures when APP_ENV=demo and the dedicated database name ends with _demo. It preserves source fixtures and leaves existing database rows intact on repeat runs. Run commands from server/README.md.

## Baseline audit

Baseline audit against GitHub main at `dea1207`.

The browser enters through `src/main.jsx` and `src/App.tsx`. The Express process enters through `server/src/index.ts` and mounts the API in `server/src/app.ts`. The Prisma schema is in `server/prisma/schema.prisma`. At baseline it is unused at runtime and has no migrations. Vercel serves the frontend SPA and rewrites all paths to its index. On December 23, 2026 UTC, a GET to the deployed /api/health returned HTTP 200 with text/html.

| Feature | Active frontend and current source | Baseline API and schema |
| --- | --- | --- |
| Artist, tours and RSVPs | App, ArtistBio, TourCalendar, TicketRsvpModal. Fixture profile, local tour edits and client-generated pass codes | Artist and tour reads and tour write use memory. Artist, Tour and TourDate models exist |
| Concerts, sports, theater, conferences | MultiDomainDirectory, EventDetailModal, static fixtures and local editor | No event API or corresponding database models |
| Assigned seating and checkout | SeatAndTierSelectorModal, MultiStepCheckoutModal. Fixed reserved set, payment timer and icon QR | No inventory, orders, payments or ticket APIs |
| Account and favorites | UserAccountDrawer and useFavorites. Browser storage | No customer, session or favorites API |
| Promoter inquiries and contacts | BookingForm, ContactForm, AdminDashboard. Local writes after delays | Public forms and unprotected inquiry read/write use in-memory arrays. Prisma models exist |
| Media, streaming and blog | Discography, MediaGallery, LiveVideoPlayer, BlogSection. Fixture metadata, placeholder embeds and previews, fabricated statistics and chat | Media and live API return constants. Album, Track, MediaItem and BlogPost models exist |
| Admin | Publicly reachable browser-local dashboard | Tour creation and inquiry management lack authentication. Dormant AdminUser schema only |

Legacy campus signup modules remain in the tree. The current App does not import ActivityOverview, AboutSection, CategoryFilter, FeaturedEvent, EventDetailsModal, MyRegistrationsModal, RegistrationForm, SearchBar or StatsBanner. Some legacy helpers are used by baseline tests. Preserve these files and fixtures during the foundation work.

## Local baseline

Use `npm ci`, `npm run build` and `npm test` at the root. The baseline server has no lockfile, so use `npm install --no-package-lock` and `npm run build` from server. The baseline API reads PORT (default 5000), NODE_ENV and CLIENT_ORIGIN (wildcard fallback). The Prisma schema declares DATABASE_URL. No database credentials are shipped.
