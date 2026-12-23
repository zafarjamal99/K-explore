# K-Explore backend

Express, TypeScript, Prisma and PostgreSQL. Run the following commands from server. Use Node 24 LTS for new development.

```sh
npm ci
npm run prisma:generate
npm run prisma:deploy
npm run build
npm start
```

Copy .env.example to .env and supply an actual PostgreSQL connection string before running migrations. `npm run prisma:migrate` creates development migrations when the schema changes. Apply checked-in migrations in deployment with `npm run prisma:deploy`.

- `GET /health` verifies that the process is running.
- `GET /ready` queries the migrated event table and returns 503 if the database or schema is unavailable.
- Public artist, tour, media, live schedule and form routes use PostgreSQL. A successful form response confirms the submission was recorded.
- Tour creation and inquiry administration require a signed-in ADMIN or SUPER_ADMIN account.

## Accounts

The API supports customer registration, login, logout and name updates. Login rotates an existing session cookie. Sessions expire after seven days, and logout revokes the stored session. Use a same-origin HTTPS API proxy or same-site HTTPS hosts in production. Send credentials on browser API requests and include `X-CSRF-Protection: 1` on writes. Configure the exact allowed frontend origin or a comma-separated list using CLIENT_ORIGIN.

To bootstrap a new administrator, run `npm run admin:create` after building and supply ADMIN_BOOTSTRAP_NAME, ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD through the operator's local secret environment. The command inserts a new account and an audit entry. It rejects duplicate emails instead of promoting an existing account. Remove the bootstrap variables after use.

Email verification and password recovery require a transactional email integration. The browser account UI will be connected in a later milestone.

## Demo fixtures and database test

Use a separate database such as `kexplore_demo` and set `APP_ENV=demo`. After applying migrations, run `npm run seed:demo`. The seed adds the artist, albums, tracks, tours, media metadata, blog posts, ten events in four categories and their tiers. It uses relative dates for new demo records and never overwrites existing fixture rows. Original synthetic fixtures remain in src/data. Seeded video metadata has no playback URL until an authorized source is configured.

Run `npm run build` then `npm run test:db` against a migrated and seeded test database. The test writes and removes its own contact and inquiry records.
