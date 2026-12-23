const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const app = require('../dist/app').default;
const { db } = require('../dist/db');

async function withServer(run) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    return await run(origin);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await db.$disconnect();
  }
}

function post(origin, path, body, request = {}) {
  return fetch(origin + path, {
    method: request.method ?? 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-protection': '1', ...request.headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('demo catalogue and form submissions survive closing and reopening the API', async () => {
  assert.equal(process.env.APP_ENV, 'demo');
  assert.match(new URL(process.env.DATABASE_URL).pathname, /_demo$/);
  let inquiryId;
  let contactId;

  try {
    await withServer(async (origin) => {
      const ready = await fetch(origin + '/ready');
      assert.equal(ready.status, 200);
      assert.deepEqual(await ready.json(), { status: 'ready' });

      const profile = await fetch(origin + '/api/artists/aurelia-vance').then((result) => result.json());
      assert.equal(profile.data.albums.length, 3);
      assert.equal(profile.data.tours.length, 8);
      assert.equal(profile.data.posts.length, 2);
      assert.deepEqual(await db.event.groupBy({
        by: ['category'], where: { organizer: { slug: 'k-explore-demo' } },
        orderBy: { category: 'asc' }, _count: true,
      }), [
        { category: 'CONCERTS', _count: 3 },
        { category: 'SPORTS', _count: 3 },
        { category: 'THEATER', _count: 2 },
        { category: 'CONFERENCES', _count: 2 },
      ]);
      const live = await fetch(origin + '/api/live').then((result) => result.json());
      assert.deepEqual(live.data, { isLive: false });

      const contact = {
        fullName: 'Integration Test',
        email: 'contact@example.invalid',
        category: 'General',
        subject: 'Integration test',
        message: 'Testing contact persistence.',
      };
      const invalid = await post(origin, '/api/forms/contact', { ...contact, role: 'ADMIN' });
      assert.equal(invalid.status, 400);
      assert.equal(await db.contactSubmission.count({ where: { email: contact.email } }), 0);

      const accepted = await post(origin, '/api/forms/contact', contact);
      assert.equal(accepted.status, 201);
      const receipt = (await accepted.json()).submission;
      assert.deepEqual(Object.keys(receipt).sort(), ['createdAt', 'id']);
      contactId = receipt.id;

      const inquiry = await post(origin, '/api/forms/booking', {
        artistName: 'Integration Test',
        promoterName: 'Integration Test',
        promoterEmail: 'promoter@example.invalid',
        promoterPhone: '5550100',
        eventDate: '2030-01-01',
        venueName: 'Test Venue',
        cityCountry: 'Test City',
        capacity: 60,
        offeredBudgetUsd: '1250.19',
        eventDetails: 'Verifying exact currency storage.',
      });
      assert.equal(inquiry.status, 201);
      inquiryId = (await inquiry.json()).inquiry.id;
    });

    await withServer(async (origin) => {
      const inquiry = await db.bookingInquiry.findUniqueOrThrow({ where: { id: inquiryId } });
      assert.equal(inquiry.status, 'PENDING');
      assert.equal(inquiry.offeredBudgetUsd.toFixed(2), '1250.19');
      const contact = await db.contactSubmission.findUniqueOrThrow({ where: { id: contactId } });
      assert.equal(contact.email, 'contact@example.invalid');
      const restricted = await fetch(origin + '/api/admin/inquiries');
      assert.equal(restricted.status, 401);
      assert.deepEqual(await restricted.json(), { success: false, error: 'Sign in required' });
    });
  } finally {
    if (inquiryId) await db.bookingInquiry.deleteMany({ where: { id: inquiryId } });
    if (contactId) await db.contactSubmission.deleteMany({ where: { id: contactId } });
    await db.$disconnect();
  }
});

test('authentication isolates accounts and protects administrator operations', async () => {
  assert.equal(process.env.APP_ENV, 'demo');
  assert.match(new URL(process.env.DATABASE_URL).pathname, /_demo$/);
  const email = `auth-${randomUUID()}@example.invalid`;
  const password = `test-only-${randomUUID()}`;
  const payload = { email, name: 'Security Test', password };
  let userId;
  let dateId;
  let inquiryId;

  try {
    await withServer(async (origin) => {
      const register = (body, headers) => post(origin, '/api/auth/register', body, { headers });
      const me = (cookie) => fetch(origin + '/api/auth/me', { headers: { cookie } });

      const crossOrigin = await register(payload, { origin: 'https://unconfigured.example.invalid' });
      assert.equal(crossOrigin.status, 403);
      assert.equal(crossOrigin.headers.get('access-control-allow-origin'), null);
      const noCsrf = await register(payload, { 'x-csrf-protection': '0' });
      assert.equal(noCsrf.status, 403);

      const invalidRole = await register({ ...payload, role: 'ADMIN' });
      assert.equal(invalidRole.status, 400);
      const registered = await register(payload, { origin: 'http://localhost:5173' });
      assert.equal(registered.status, 201);
      assert.equal(registered.headers.get('access-control-allow-origin'), 'http://localhost:5173');
      assert.equal(registered.headers.get('cache-control'), 'no-store');
      const cookieHeader = registered.headers.get('set-cookie');
      assert.match(cookieHeader, /; HttpOnly/);
      assert.match(cookieHeader, /; SameSite=Lax/);
      const cookie = cookieHeader.split(';')[0];
      const account = (await registered.json()).data;
      userId = account.id;
      assert.equal(account.role, 'CUSTOMER');
      assert.equal(account.passwordHash, undefined);
      const stored = await db.user.findUniqueOrThrow({ where: { id: userId } });
      assert.match(stored.passwordHash, /^scrypt-v1:/);
      assert.notEqual(stored.passwordHash, password);
      const session = await db.session.findFirstOrThrow({ where: { userId } });
      assert.notEqual(session.tokenHash, cookie.split('=')[1]);

      assert.equal((await me('')).status, 401);
      assert.equal((await fetch(origin + '/api/admin/inquiries', { headers: { cookie } })).status, 403);
      assert.equal((await post(origin, '/api/tours', {}, { headers: { cookie } })).status, 403);
      const changeOther = await post(origin, '/api/auth/me', { id: randomUUID(), name: 'Changed' }, {
        method: 'PATCH', headers: { cookie },
      });
      assert.equal(changeOther.status, 400);
      const renamed = await post(origin, '/api/auth/me', { name: 'Renamed Account' }, {
        method: 'PATCH', headers: { cookie },
      });
      assert.equal((await renamed.json()).data.name, 'Renamed Account');
      const wrongPassword = await post(origin, '/api/auth/login', { email, password: 'incorrect' });
      assert.equal(wrongPassword.status, 401);
      const loggedIn = await post(origin, '/api/auth/login', { email, password }, { headers: { cookie } });
      assert.equal(loggedIn.status, 200);
      const rotated = loggedIn.headers.get('set-cookie').split(';')[0];
      assert.notEqual(rotated, cookie);
      assert.equal((await me(cookie)).status, 401);
      assert.equal((await me(rotated)).status, 200);

      await db.user.update({ where: { id: userId }, data: { role: 'ADMIN' } });
      const created = await post(origin, '/api/tours', {
        tourId: 'solstice-2026', venue: 'Test Venue', city: 'Test City', country: 'Test Country',
        region: 'Europe', eventDate: '2030-01-01T20:00:00+01:00', timeZone: 'Europe/Paris',
      }, { headers: { cookie: rotated } });
      assert.equal(created.status, 201);
      const date = (await created.json()).data;
      dateId = date.id;
      assert.equal(date.eventDate, '2030-01-01T19:00:00.000Z');
      assert.equal(await db.auditLog.count({ where: { actorId: userId, entityId: dateId } }), 1);

      const inquiry = await db.bookingInquiry.create({
        data: {
          artistName: 'Test', promoterName: 'Test Promoter', promoterEmail: email, promoterPhone: '5550100',
          eventDate: '2030-01-01', venueName: 'Test Venue', cityCountry: 'Test City', capacity: 100,
          offeredBudgetUsd: '1000.01', eventDetails: 'Integration test inquiry.',
        },
      });
      inquiryId = inquiry.id;
      const list = await fetch(origin + '/api/admin/inquiries?limit=1', { headers: { cookie: rotated } });
      assert.equal(list.status, 200);
      assert.equal(list.headers.get('cache-control'), 'no-store');
      const updated = await post(origin, `/api/admin/inquiries/${inquiryId}`, { status: 'REVIEWING' }, {
        method: 'PATCH', headers: { cookie: rotated },
      });
      assert.equal(updated.status, 200);
      assert.equal((await updated.json()).data.status, 'REVIEWING');
      assert.equal(await db.auditLog.count({ where: { actorId: userId, entityId: inquiryId } }), 1);

      const logout = await post(origin, '/api/auth/logout', undefined, { headers: { cookie: rotated } });
      assert.equal(logout.status, 204);
      assert.equal((await me(rotated)).status, 401);
      const finalLogin = await post(origin, '/api/auth/login', { email, password });
      assert.equal(finalLogin.status, 200);
      const expiredCookie = finalLogin.headers.get('set-cookie').split(';')[0];
      await db.session.updateMany({
        where: { userId, revokedAt: null },
        data: { createdAt: new Date('2020-01-01'), expiresAt: new Date('2020-01-02') },
      });
      assert.equal((await me(expiredCookie)).status, 401);
    });
  } finally {
    if (dateId) await db.tourDate.deleteMany({ where: { id: dateId } });
    if (inquiryId) await db.bookingInquiry.deleteMany({ where: { id: inquiryId } });
    if (userId) {
      await db.auditLog.deleteMany({ where: { actorId: userId } });
      await db.user.deleteMany({ where: { id: userId } });
    }
    await db.$disconnect();
  }
});

test('organizer access is scoped and only published events reach the catalogue', async () => {
  assert.equal(process.env.APP_ENV, 'demo');
  assert.match(new URL(process.env.DATABASE_URL).pathname, /_demo$/);
  const { createHash, randomBytes } = require('node:crypto');
  const keys = [randomUUID(), randomUUID()];
  const users = [];
  const organizers = [];
  let venueId;
  let eventId;
  let tierId;
  const slug = `catalogue-test-${keys[0]}`;

  try {
    await withServer(async (origin) => {
      const cookies = [];
      for (const key of keys) {
        const token = randomBytes(32).toString('base64url');
        const tokenHash = createHash('sha256').update(token).digest('hex');
        const user = await db.user.create({
          data: {
            email: `${key}@example.invalid`, name: 'Catalogue Test', passwordHash: 'unused',
            role: 'ORGANIZER', sessions: { create: { tokenHash, expiresAt: new Date(Date.now() + 60_000) } },
          },
        });
        users.push(user.id);
        const organizer = await db.organizer.create({
          data: { slug: key, name: 'Catalogue Test', members: { create: { userId: user.id } } },
        });
        organizers.push(organizer.id);
        cookies.push(`kx_session=${token}`);
      }
      const [ownCookie, otherCookie] = cookies;
      const own = { headers: { cookie: ownCookie } };
      const other = { headers: { cookie: otherCookie } };
      const venue = await post(origin, '/api/organizer/venues', {
        slug, name: 'Catalogue Venue', city: 'Catalogue City', country: 'India',
      }, own);
      assert.equal(venue.status, 201);
      venueId = (await venue.json()).data.id;
      const input = {
        organizerId: organizers[0], title: 'Catalogue Release Test', slug, description: 'A draft fixture for the publishing workflow.',
        domain: 'theater', category: 'Catalogue Category', venueId, startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        timeZone: 'Asia/Kolkata',
      };
      assert.equal((await post(origin, '/api/organizer/events', input, other)).status, 404);
      const created = await post(origin, '/api/organizer/events', input, own);
      assert.equal(created.status, 201);
      const event = (await created.json()).data;
      eventId = event.id;
      assert.equal(event.status, 'DRAFT');
      assert.equal(event.isSynthetic, true);
      assert.equal((await fetch(origin + `/api/events/${slug}`)).status, 404);

      const otherList = await fetch(origin + '/api/organizer/events', other).then((result) => result.json());
      assert.deepEqual(otherList.data.items, []);
      const otherPatch = await post(origin, `/api/organizer/events/${eventId}`, { title: 'Changed' }, { ...other, method: 'PATCH' });
      assert.equal(otherPatch.status, 404);
      const statusUrl = `/api/organizer/events/${eventId}/status`;
      const status = (body) => post(origin, statusUrl, body, { ...own, method: 'PATCH' });
      assert.equal((await status({ status: 'PUBLISHED' })).status, 409);
      const tier = await post(origin, `/api/organizer/events/${eventId}/tiers`, {
        name: 'Stalls', capacity: 15, unitPriceMinor: 1200,
      }, own);
      assert.equal(tier.status, 201);
      tierId = (await tier.json()).data.id;

      assert.equal((await status({ status: 'PUBLISHED', publishAt: new Date(Date.now() + 60_000).toISOString() })).status, 200);
      assert.equal((await fetch(origin + `/api/events/${slug}`)).status, 404);
      assert.equal((await status({ status: 'PUBLISHED', publishAt: null })).status, 200);
      const list = await fetch(origin + '/api/events?domain=theater&city=catalogue%20city&sort=price-asc&q=release&limit=1')
        .then((result) => result.json());
      assert.equal(list.data.items.length, 1);
      assert.equal(list.data.items[0].slug, slug);
      assert.equal(list.data.items[0].tiers[0].available, 15);
      assert.equal(list.data.items[0].isBookable, true);
      assert.equal(list.data.hasMore, false);
      const facets = await fetch(origin + '/api/events/filters?domain=theater').then((result) => result.json());
      assert.ok(facets.data.categories.includes('Catalogue Category'));
      assert.ok(facets.data.cities.includes('Catalogue City'));
      assert.equal((await status({ status: 'CANCELLED' })).status, 200);
      assert.equal((await fetch(origin + `/api/events/${slug}`)).status, 404);
    });
  } finally {
    if (users.length) await db.auditLog.deleteMany({ where: { actorId: { in: users } } });
    if (tierId) await db.ticketTier.deleteMany({ where: { id: tierId } });
    if (eventId) await db.event.deleteMany({ where: { id: eventId } });
    if (venueId) await db.venue.deleteMany({ where: { id: venueId } });
    if (organizers.length) await db.organizer.deleteMany({ where: { id: { in: organizers } } });
    if (users.length) await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  }
});
