const assert = require('node:assert/strict');
const { once } = require('node:events');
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

function post(origin, path, body) {
  return fetch(origin + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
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
      assert.deepEqual(await db.event.groupBy({ by: ['category'], orderBy: { category: 'asc' }, _count: true }), [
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
      assert.equal(restricted.status, 503);
      assert.deepEqual(await restricted.json(), { success: false, error: 'This operation is unavailable' });
    });
  } finally {
    if (inquiryId) await db.bookingInquiry.deleteMany({ where: { id: inquiryId } });
    if (contactId) await db.contactSubmission.deleteMany({ where: { id: contactId } });
    await db.$disconnect();
  }
});
