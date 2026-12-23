const assert = require('node:assert/strict');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const app = require('../dist/app').default;
const { db } = require('../dist/db');

test('simultaneous seat and GA reservations protect inventory, idempotency and ownership', async () => {
  assert.equal(process.env.APP_ENV, 'demo');
  assert.match(new URL(process.env.DATABASE_URL).pathname, /_demo$/);

  const unique = randomUUID();
  const users = [];
  const cookies = [];
  let venue;
  let organizer;
  let event;
  let layout;
  let seat;

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  const post = (path, cookie, body, key = randomUUID()) => fetch(origin + path, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'x-csrf-protection': '1', 'idempotency-key': key },
    body: JSON.stringify(body),
  });

  try {
    for (const index of [0, 1]) {
      const token = randomBytes(32).toString('base64url');
      cookies.push(`kx_session=${token}`);
      const user = await db.user.create({
        data: {
          email: `booking-${index}-${unique}@example.invalid`,
          name: 'Booking Test', passwordHash: 'unused',
          sessions: { create: { tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 60_000) } },
        },
      });
      users.push(user.id);
    }
    organizer = await db.organizer.create({ data: { slug: unique, name: 'Booking Test', isSynthetic: true } });
    venue = await db.venue.create({ data: { slug: unique, name: 'Booking Venue', city: 'Test City', country: 'India' } });
    event = await db.event.create({
      data: {
        slug: unique, title: 'Booking Test Event', description: 'Reservation concurrency fixture', startsAt: new Date(Date.now() + 86_400_000),
        organizerId: organizer.id, venueId: venue.id, category: 'THEATER', timeZone: 'Asia/Kolkata', status: 'PUBLISHED', isSynthetic: true,
      },
    });
    layout = await db.seatingLayout.create({ data: { venueId: venue.id, name: 'Main' } });
    seat = await db.seat.create({ data: { layoutId: layout.id, section: 'Main', row: 'A', label: '1' } });
    const assigned = await db.ticketTier.create({
      data: { eventId: event.id, name: 'Assigned', mode: 'ASSIGNED', capacity: 1, unitPriceMinor: 1250, currency: 'USD' },
    });
    const ga = await db.ticketTier.create({
      data: { eventId: event.id, name: 'GA', mode: 'GENERAL_ADMISSION', capacity: 2, unitPriceMinor: 500, currency: 'USD' },
    });
    await db.eventSeat.create({ data: { eventId: event.id, seatId: seat.id, tierId: assigned.id } });

    const keys = cookies.map(() => randomUUID());
    const input = { eventId: event.id, tierId: assigned.id, quantity: 1, seatIds: [seat.id] };
    const results = await Promise.all(cookies.map((cookie, index) => post('/api/orders', cookie, input, keys[index])));
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
    const winner = results.findIndex(({ status }) => status === 201);
    const loser = 1 - winner;
    const order = (await results[winner].json()).data;
    assert.equal(order.totalMinor, 1250);
    assert.deepEqual(order.items[0].seatLabels, ['Main / A / 1']);
    assert.equal(await db.seatClaim.count({ where: { eventId: event.id } }), 1);

    const seatUrl = origin + `/api/events/${event.slug}/tiers/${assigned.id}/seats`;
    assert.equal((await (await fetch(seatUrl)).json()).data[0].available, false);
    const replay = await post('/api/orders', cookies[winner], input, keys[winner]);
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).data.id, order.id);
    const reuse = await post('/api/orders', cookies[winner], { ...input, seatIds: [], tierId: ga.id }, keys[winner]);
    assert.equal(reuse.status, 409);
    const privateOrder = await fetch(origin + `/api/orders/${order.id}`, { headers: { cookie: cookies[loser] } });
    assert.equal(privateOrder.status, 404);
    const otherList = await fetch(origin + '/api/orders', { headers: { cookie: cookies[loser] } });
    assert.deepEqual((await otherList.json()).data.items, []);

    await db.seatHold.update({ where: { orderId: order.id }, data: { expiresAt: new Date('2020-01-01') } });
    assert.equal((await (await fetch(seatUrl)).json()).data[0].available, true);
    const rebook = await post('/api/orders', cookies[loser], input, keys[loser]);
    assert.equal(rebook.status, 201);
    const newOrder = (await rebook.json()).data;
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status, 'EXPIRED');
    assert.equal((await post(`/api/orders/${newOrder.id}/cancel`, cookies[loser], {})).status, 200);
    assert.equal(await db.seatClaim.count({ where: { eventId: event.id } }), 0);

    const gaResults = await Promise.all(cookies.map((cookie) => post('/api/orders', cookie, { eventId: event.id, tierId: ga.id, quantity: 2 })));
    assert.deepEqual(gaResults.map(({ status }) => status).sort(), [201, 409]);
    const gaOrder = (await gaResults.find(({ status }) => status === 201).json()).data;
    assert.equal(gaOrder.totalMinor, 1000);
    assert.equal((await db.orderItem.aggregate({ where: { tierId: ga.id }, _sum: { quantity: true } }))._sum.quantity, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (event) {
      const orders = await db.order.findMany({ where: { eventId: event.id }, select: { id: true } });
      await db.auditLog.deleteMany({ where: { entityId: { in: orders.map(({ id }) => id) } } });
      await db.seatClaim.deleteMany({ where: { eventId: event.id } });
      await db.seatHold.deleteMany({ where: { eventId: event.id } });
      await db.orderItem.deleteMany({ where: { eventId: event.id } });
      await db.order.deleteMany({ where: { eventId: event.id } });
      await db.eventSeat.deleteMany({ where: { eventId: event.id } });
      await db.ticketTier.deleteMany({ where: { eventId: event.id } });
      await db.event.delete({ where: { id: event.id } });
    }
    if (seat) await db.seat.delete({ where: { id: seat.id } });
    if (layout) await db.seatingLayout.delete({ where: { id: layout.id } });
    if (venue) await db.venue.delete({ where: { id: venue.id } });
    if (organizer) await db.organizer.delete({ where: { id: organizer.id } });
    if (users.length) await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  }
});
