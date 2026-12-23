import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { OrderView, SeatAvailability } from '../../../shared/booking';
import { HttpError } from '../middleware/http';
import { db } from '../db';

const holdDurationMs = 10 * 60_000;
const identifier = z.string().min(1).max(150);
export const reservationInput = z.object({
  eventId: identifier,
  tierId: identifier,
  quantity: z.number().int().min(1).max(10),
  seatIds: z.array(z.string().uuid()).max(10).default([]),
}).strict().refine((data) => new Set(data.seatIds).size === data.seatIds.length, 'Choose distinct seats');

type Reservation = z.infer<typeof reservationInput>;

const orderInclude = {
  hold: { select: { expiresAt: true } },
  event: { select: { slug: true, title: true, startsAt: true, timeZone: true } },
  items: { select: { id: true, tier: { select: { name: true } }, quantity: true, unitPriceMinor: true, seatLabels: true } },
} satisfies Prisma.OrderInclude;

type StoredOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

function orderView(order: StoredOrder, now: Date): OrderView {
  const { id, eventId, event, status, totalMinor, feeMinor, currency, createdAt, items, hold } = order;
  return {
    id, eventId, totalMinor, feeMinor, currency, items,
    event: { ...event, startsAt: event.startsAt.toISOString() },
    status: status === 'PENDING' && hold && hold.expiresAt <= now ? 'EXPIRED' : status,
    createdAt: createdAt.toISOString(),
    expiresAt: hold?.expiresAt.toISOString() ?? null,
  };
}

export async function lockEvent(tx: Prisma.TransactionClient, eventId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
  if (!rows.length) throw new HttpError(404, 'Event not found');
}

export async function releaseHold(tx: Prisma.TransactionClient, orderId: string, now: Date) {
  await tx.seatClaim.deleteMany({ where: { orderId } });
  await tx.seatHold.updateMany({ where: { orderId, releasedAt: null }, data: { releasedAt: now } });
}

async function expireHolds(tx: Prisma.TransactionClient, eventId: string, now: Date) {
  const expired = await tx.order.findMany({
    where: { eventId, status: 'PENDING', hold: { is: { expiresAt: { lte: now }, releasedAt: null } } },
    select: { id: true },
  });
  const ids = expired.map(({ id }) => id);
  if (!ids.length) return;
  await tx.order.updateMany({ where: { id: { in: ids } }, data: { status: 'EXPIRED' } });
  await tx.seatClaim.deleteMany({ where: { eventId, orderId: { in: ids } } });
  await tx.seatHold.updateMany({ where: { eventId, orderId: { in: ids } }, data: { releasedAt: now } });
}

export async function sweepExpiredHolds() {
  const now = new Date();
  const candidates = await db.seatHold.findMany({
    where: { releasedAt: null, expiresAt: { lte: now }, order: { status: 'PENDING' } },
    orderBy: { expiresAt: 'asc' },
    select: { eventId: true },
    take: 100,
  });
  for (const eventId of new Set(candidates.map((hold) => hold.eventId))) {
    await db.$transaction(async (tx) => {
      await lockEvent(tx, eventId);
      await expireHolds(tx, eventId, now);
    });
  }
}

function assertBookable(event: { status: string; startsAt: Date; publishAt: Date | null }, now: Date) {
  if (event.status !== 'PUBLISHED' || event.startsAt <= now || (event.publishAt && event.publishAt > now)) {
    throw new HttpError(409, 'This event is unavailable for booking');
  }
}

async function existingOrder(tx: Prisma.TransactionClient, userId: string, idempotencyKey: string, requestHash: string) {
  const existing = await tx.order.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey } },
    include: orderInclude,
  });
  if (existing && existing.requestHash !== requestHash) throw new HttpError(409, 'Idempotency key was used for a different request');
  return existing;
}

export async function reserve(userId: string, idempotencyKey: string, input: Reservation) {
  const seatIds = [...input.seatIds].sort();
  const requestHash = createHash('sha256').update(JSON.stringify([input.eventId, input.tierId, input.quantity, seatIds])).digest('hex');

  try {
    return await db.$transaction(async (tx) => {
      await lockEvent(tx, input.eventId);
      const now = new Date();
      await expireHolds(tx, input.eventId, now);
      const existing = await existingOrder(tx, userId, idempotencyKey, requestHash);
      if (existing) return { created: false, data: orderView(existing, now) };

      const event = await tx.event.findUniqueOrThrow({ where: { id: input.eventId } });
      assertBookable(event, now);
      const tier = await tx.ticketTier.findUnique({ where: { eventId_id: { eventId: event.id, id: input.tierId } } });
      if (!tier) throw new HttpError(404, 'Ticket tier not found');

      const assigned = tier.mode === 'ASSIGNED';
      if (assigned ? seatIds.length !== input.quantity : seatIds.length !== 0) {
        throw new HttpError(400, assigned ? 'Choose a seat for every admission' : 'General admission has no assigned seats');
      }

      const sales = await tx.orderItem.aggregate({
        where: { eventId: event.id, tierId: tier.id, order: { status: { in: ['PENDING', 'CONFIRMED'] } } },
        _sum: { quantity: true },
      });
      if ((sales._sum.quantity ?? 0) + input.quantity > tier.capacity) {
        throw new HttpError(409, 'Not enough tickets are available');
      }

      const seats = seatIds.length ? await tx.eventSeat.findMany({
        where: { eventId: event.id, tierId: tier.id, seatId: { in: seatIds }, claims: { none: {} } },
        select: { seat: { select: { section: true, row: true, label: true } } },
        orderBy: { seatId: 'asc' },
      }) : [];
      if (seats.length !== seatIds.length) throw new HttpError(409, 'A selected seat is unavailable');

      const expiresAt = new Date(Math.min(now.getTime() + holdDurationMs, event.startsAt.getTime()));
      const order = await tx.order.create({
        data: {
          userId, eventId: event.id, idempotencyKey, requestHash, currency: tier.currency,
          totalMinor: tier.unitPriceMinor * input.quantity,
        },
      });
      await tx.orderItem.create({
        data: {
          orderId: order.id, eventId: event.id, tierId: tier.id, quantity: input.quantity, unitPriceMinor: tier.unitPriceMinor,
          seatLabels: seats.map(({ seat }) => [seat.section, seat.row, seat.label].join(' / ')),
        },
      });
      await tx.seatHold.create({ data: { eventId: event.id, orderId: order.id, expiresAt } });
      if (seatIds.length) {
        await tx.seatClaim.createMany({
          data: seatIds.map((seatId) => ({ eventId: event.id, seatId, orderId: order.id })),
        });
      }

      return {
        created: true,
        data: orderView(await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude }), now),
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const order = await existingOrder(db, userId, idempotencyKey, requestHash);
      if (order) return { created: false, data: orderView(order, new Date()) };
      throw new HttpError(409, 'A selected seat is unavailable');
    }
    throw error;
  }
}

async function ownedOrder(tx: Prisma.TransactionClient, userId: string, id: string) {
  const order = await tx.order.findFirst({ where: { id, userId }, include: orderInclude });
  if (!order) throw new HttpError(404, 'Order not found');
  return order;
}

export async function getOrder(userId: string, id: string) {
  return orderView(await ownedOrder(db, userId, id), new Date());
}

export async function listOrders(userId: string, page: number) {
  const orders = await db.order.findMany({
    where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: orderInclude, skip: (page - 1) * 20, take: 21,
  });
  const now = new Date();
  return { items: orders.slice(0, 20).map((order) => orderView(order, now)), page, hasMore: orders.length > 20 };
}

export async function cancelReservation(userId: string, id: string) {
  const existing = await ownedOrder(db, userId, id);
  return db.$transaction(async (tx) => {
    await lockEvent(tx, existing.eventId);
    const now = new Date();
    await expireHolds(tx, existing.eventId, now);
    const current = await ownedOrder(tx, userId, id);
    if (current.status === 'CANCELLED' || current.status === 'EXPIRED') return orderView(current, now);
    if (current.status !== 'PENDING') throw new HttpError(409, 'This order requires a cancellation review');

    await tx.order.update({ where: { id }, data: { status: 'CANCELLED' } });
    await releaseHold(tx, id, now);
    await tx.auditLog.create({ data: { actorId: userId, action: 'order.cancelled', entityType: 'Order', entityId: id } });
    return orderView(await ownedOrder(tx, userId, id), now);
  });
}

export async function publicSeats(slug: string, tierId: string): Promise<SeatAvailability[]> {
  const now = new Date();
  const tier = await db.ticketTier.findFirst({
    where: {
      id: tierId, mode: 'ASSIGNED',
      event: { slug, status: 'PUBLISHED', startsAt: { gt: now }, OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
    },
    select: {
      seats: {
        select: {
          seat: { select: { id: true, section: true, row: true, label: true } },
          claims: {
            where: { hold: { order: { OR: [{ status: 'CONFIRMED' }, { status: 'PENDING', hold: { is: { expiresAt: { gt: now }, releasedAt: null } } }] } } },
            select: { seatId: true },
          },
        },
        orderBy: [{ seat: { section: 'asc' } }, { seat: { row: 'asc' } }, { seat: { label: 'asc' } }],
      },
    },
  });
  if (!tier) throw new HttpError(404, 'Assigned seating is unavailable');
  return tier.seats.map(({ seat, claims }) => ({ ...seat, available: claims.length === 0 }));
}
