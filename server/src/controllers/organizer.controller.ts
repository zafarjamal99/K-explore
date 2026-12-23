import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db';
import { HttpError } from '../middleware/http';
import type { Profile } from '../services/sessions';
import { domainInput, domains, slugInput } from '../services/catalogue';

const text = z.string().trim().min(1).max(200);
const utcDate = z.string().datetime({ offset: true }).transform((value) => new Date(value));
const timeZone = text.refine((value) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Use a supported time zone');
const httpsImage = z.string().max(2000).url().refine((value) => /^https:\/\//i.test(value));
const eventInput = z.object({
  title: text,
  slug: slugInput,
  description: z.string().trim().min(10).max(8000),
  domain: domainInput,
  category: z.string().trim().min(1).max(100),
  venueId: z.string().uuid(),
  startsAt: utcDate,
  endsAt: utcDate.nullable().optional(),
  timeZone,
  imageUrl: httpsImage.nullable().optional(),
}).strict();
const includeEvent = { venue: true, tiers: true } satisfies Prisma.EventInclude;
const statuses = {
  DRAFT: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['DRAFT', 'CANCELLED', 'ARCHIVED'],
  CANCELLED: ['ARCHIVED'],
  ARCHIVED: [],
} satisfies Record<string, string[]>;

function owner(actor: Profile): Prisma.OrganizerWhereInput {
  return actor.role === 'ORGANIZER' ? { members: { some: { userId: actor.id } } } : {};
}

async function requireOrganizer(tx: Prisma.TransactionClient, actor: Profile, id: string) {
  const organization = await tx.organizer.findFirst({ where: { id, ...owner(actor) } });
  if (!organization) throw new HttpError(404, 'Organizer not found');
  return organization;
}

async function requireEvent(tx: Prisma.TransactionClient, actor: Profile, id: string) {
  const event = await tx.event.findFirst({ where: { id, organizer: owner(actor) } });
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

async function audit(tx: Prisma.TransactionClient, actorId: string, action: string, entityId: string, entityType = 'Event') {
  await tx.auditLog.create({ data: { actorId, action, entityId, entityType } });
}

async function write<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  try {
    return await db.$transaction(operation, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2034') throw new HttpError(409, 'Concurrent update. Reload and try again.');
      if (error.code === 'P2002') throw new HttpError(409, 'A record with these details already exists');
      if (error.code === 'P2003') throw new HttpError(400, 'Related record is unavailable');
    }
    throw error;
  }
}

export const createOrganizer = async (req: Request, res: Response) => {
  const actor = req.actor!;
  const { slug, name, managerId } = z.object({ slug: slugInput, name: text, managerId: z.string().uuid() }).strict().parse(req.body);
  const organizer = await write(async (tx) => {
    const manager = await tx.user.findUnique({ where: { id: managerId }, select: { role: true } });
    if (!manager || (manager.role !== 'CUSTOMER' && manager.role !== 'ORGANIZER')) {
      throw new HttpError(400, 'Choose a customer or organizer account');
    }
    const organizer = await tx.organizer.create({
      data: { slug, name, isSynthetic: process.env.APP_ENV === 'demo', members: { create: { userId: managerId } } },
    });
    await tx.user.update({ where: { id: managerId }, data: { role: 'ORGANIZER' } });
    await audit(tx, actor.id, 'organizer.created', organizer.id, 'Organizer');
    return organizer;
  });
  res.status(201).json({ success: true, data: organizer });
};

export const listOrganizers = async (req: Request, res: Response) => {
  const data = await db.organizer.findMany({
    where: owner(req.actor!), orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 100,
  });
  res.json({ success: true, data });
};

export const listVenues = async (_req: Request, res: Response) => {
  const data = await db.venue.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 100 });
  res.json({ success: true, data });
};

export const createVenue = async (req: Request, res: Response) => {
  const input = z.object({ slug: slugInput, name: text, city: text, country: text }).strict().parse(req.body);
  const venue = await write(async (tx) => {
    const venue = await tx.venue.create({ data: input });
    await audit(tx, req.actor!.id, 'venue.created', venue.id, 'Venue');
    return venue;
  });
  res.status(201).json({ success: true, data: venue });
};

export const listOrganizerEvents = async (req: Request, res: Response) => {
  const { page } = z.object({ page: z.coerce.number().int().min(1).max(1000).default(1) }).strict().parse(req.query);
  const items = await db.event.findMany({
    where: { organizer: owner(req.actor!) },
    orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
    skip: (page - 1) * 25,
    take: 26,
    include: includeEvent,
  });
  res.json({ success: true, data: { items: items.slice(0, 25), page, hasMore: items.length > 25 } });
};

export const createEvent = async (req: Request, res: Response) => {
  const actor = req.actor!;
  const { organizerId, domain, category, ...input } = eventInput.extend({ organizerId: z.string().uuid() }).parse(req.body);
  if (input.endsAt && input.endsAt <= input.startsAt) throw new HttpError(400, 'End time must follow the start time');
  const data = await write(async (tx) => {
    const organizer = await requireOrganizer(tx, actor, organizerId);
    const event = await tx.event.create({
      data: {
        ...input, organizerId, category: domains[domain], editorial: { category },
        isSynthetic: organizer.isSynthetic || process.env.APP_ENV === 'demo',
      },
      include: includeEvent,
    });
    await audit(tx, actor.id, 'event.created', event.id);
    return event;
  });
  res.status(201).json({ success: true, data });
};

export const updateEvent = async (req: Request, res: Response) => {
  const actor = req.actor!;
  const id = text.parse(req.params.id);
  const { category, ...changes } = eventInput.omit({ domain: true, slug: true }).partial().parse(req.body);
  if (category === undefined && Object.keys(changes).length === 0) throw new HttpError(400, 'Provide at least one change');

  const data = await write(async (tx) => {
    const event = await requireEvent(tx, actor, id);
    if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') throw new HttpError(409, 'This event is closed');
    const scheduleChanged = (changes.startsAt && changes.startsAt.getTime() !== event.startsAt.getTime()) ||
      (changes.endsAt !== undefined && changes.endsAt?.getTime() !== event.endsAt?.getTime());
    const venueChanged = changes.venueId && changes.venueId !== event.venueId;
    if (venueChanged && await tx.eventSeat.count({ where: { eventId: id } })) {
      throw new HttpError(409, 'Remove the existing seat configuration before changing venues');
    }
    if ((venueChanged || scheduleChanged) &&
        await tx.order.count({ where: { eventId: id, status: { in: ['PENDING', 'CONFIRMED'] } } })) {
      throw new HttpError(409, 'Schedule or venue changes require resolving active orders');
    }

    const startsAt = changes.startsAt ?? event.startsAt;
    const endsAt = changes.endsAt === undefined ? event.endsAt : changes.endsAt;
    if (endsAt && endsAt <= startsAt) throw new HttpError(400, 'End time must follow the start time');
    const editorial = event.editorial && typeof event.editorial === 'object' && !Array.isArray(event.editorial)
      ? event.editorial as Prisma.InputJsonObject : {};
    const updated = await tx.event.update({
      where: { id },
      data: { ...changes, ...(category === undefined ? {} : { editorial: { ...editorial, category } }) },
      include: includeEvent,
    });
    await audit(tx, actor.id, 'event.updated', id);
    return updated;
  });
  res.json({ success: true, data });
};

export const changeEventStatus = async (req: Request, res: Response) => {
  const actor = req.actor!;
  const id = text.parse(req.params.id);
  const { status, publishAt } = z.object({
    status: z.enum(['DRAFT', 'PUBLISHED', 'CANCELLED', 'ARCHIVED']),
    publishAt: utcDate.nullable().optional(),
  }).strict().parse(req.body);
  if (publishAt && status !== 'PUBLISHED') throw new HttpError(400, 'Schedule a publish date only when publishing');
  const data = await write(async (tx) => {
    const event = await requireEvent(tx, actor, id);
    const allowed: readonly string[] = statuses[event.status];
    if (!allowed.includes(status) && !(status === 'PUBLISHED' && event.status === 'PUBLISHED')) {
      throw new HttpError(409, 'This status transition is unavailable');
    }
    if (status === 'PUBLISHED') {
      if (Math.max(Date.now(), publishAt?.getTime() ?? 0) >= event.startsAt.getTime()) {
        throw new HttpError(409, 'Publish before the event starts');
      }
      if (!(await tx.ticketTier.count({ where: { eventId: id, capacity: { gt: 0 } } }))) {
        throw new HttpError(409, 'Configure a ticket tier before publishing');
      }
    }
    if (status === 'ARCHIVED' &&
        await tx.order.count({ where: { eventId: id, status: { in: ['PENDING', 'CONFIRMED'] } } })) {
      throw new HttpError(409, 'Resolve active orders before archiving');
    }
    const updated = await tx.event.update({
      where: { id }, data: { status, publishAt: status === 'PUBLISHED' ? publishAt ?? null : null },
      include: includeEvent,
    });
    await audit(tx, actor.id, `event.${status.toLowerCase()}`, id);
    return updated;
  });
  res.json({ success: true, data });
};

export const createEventTier = async (req: Request, res: Response) => {
  const actor = req.actor!;
  const eventId = text.parse(req.params.id);
  const input = z.object({
    name: text,
    capacity: z.number().int().positive().max(100_000),
    unitPriceMinor: z.number().int().min(0).max(100_000_000),
    seats: z.array(z.object({ section: text, row: text, label: text }).strict()).min(1).max(500).optional(),
  }).strict()
    .refine((tier) => !tier.seats || tier.seats.length === tier.capacity, 'Assigned tier capacity must equal the number of seats')
    .parse(req.body);
  const { seats, ...tierInput } = input;
  const data = await write(async (tx) => {
    const event = await requireEvent(tx, actor, eventId);
    if (event.status !== 'DRAFT') throw new HttpError(409, 'Set the event to draft before configuring tiers');
    const tier = await tx.ticketTier.create({
      data: { ...tierInput, eventId, mode: seats ? 'ASSIGNED' : 'GENERAL_ADMISSION', currency: 'USD' },
    });
    if (seats) {
      const name = `Event ${event.id}`;
      const layout = await tx.seatingLayout.upsert({
        where: { venueId_name: { venueId: event.venueId, name } },
        create: { venueId: event.venueId, name },
        update: {},
      });
      const rows = seats.map((seat) => ({ ...seat, layoutId: layout.id, id: randomUUID() }));
      await tx.seat.createMany({ data: rows });
      await tx.eventSeat.createMany({
        data: rows.map((seat) => ({ eventId, tierId: tier.id, seatId: seat.id })),
      });
    }
    await audit(tx, actor.id, 'ticket_tier.created', tier.id, 'TicketTier');
    return tier;
  });
  res.status(201).json({ success: true, data });
};
