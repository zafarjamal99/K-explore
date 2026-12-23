import { EventCategory, Prisma } from '@prisma/client';
import type { CatalogEvent, CatalogFilters, CatalogPage } from '../../../shared/catalogue';
import { z } from 'zod';
import { db } from '../db';

export const domains = {
  concerts: EventCategory.CONCERTS,
  sports: EventCategory.SPORTS,
  theater: EventCategory.THEATER,
  conferences: EventCategory.CONFERENCES,
};

export const domainInput = z.enum(['concerts', 'sports', 'theater', 'conferences']);
export const slugInput = z.string().min(1).max(150).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const catalogueQuery = z.object({
  domain: domainInput.optional(),
  city: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().max(200).optional(),
  ids: z.string().max(10000).transform((value) => [...new Set(value.split(','))])
    .pipe(z.array(z.string().regex(/^[A-Za-z0-9-]{1,150}$/)).max(50)).optional(),
  sort: z.enum(['popular', 'date', 'price-asc', 'price-desc']).default('popular'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
}).strict();

type Query = z.infer<typeof catalogueQuery>;
const ordering = {
  popular: Prisma.sql`e."editorial" ->> 'isTrending' DESC NULLS LAST, e."startsAt", e.id`,
  date: Prisma.sql`e."startsAt", e.id`,
  'price-asc': Prisma.sql`pricing.min_price ASC NULLS LAST, e."startsAt", e.id`,
  'price-desc': Prisma.sql`pricing.min_price DESC NULLS LAST, e."startsAt", e.id`,
};

const includePublic = {
  venue: { select: { name: true, city: true, country: true } },
  tiers: { orderBy: [{ unitPriceMinor: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.EventInclude;

type PublicEvent = Prisma.EventGetPayload<{ include: typeof includePublic }>;

function publicProjection(event: PublicEvent, used: Map<string, number>, now: Date): CatalogEvent {
  const tiers = event.tiers.map(({ id, name, mode, currency, unitPriceMinor, capacity }) => ({
    id, name, mode, currency, unitPriceMinor, capacity,
    available: Math.max(0, capacity - (used.get(id) ?? 0)),
  }));

  return {
    id: event.id,
    slug: event.slug,
    domain: event.category.toLowerCase() as CatalogEvent['domain'],
    title: event.title,
    description: event.description,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timeZone: event.timeZone,
    imageUrl: event.imageUrl,
    isSynthetic: event.isSynthetic,
    isBookable: event.status === 'PUBLISHED' && event.startsAt > now && tiers.some((tier) => tier.available > 0),
    city: event.venue.city,
    country: event.venue.country,
    venue: event.venue.name,
    editorial: event.editorial,
    tiers,
  };
}

async function availability(tx: Prisma.TransactionClient, events: PublicEvent[], now: Date) {
  const ids = events.flatMap((event) => event.tiers.map((tier) => tier.id));
  if (ids.length === 0) return new Map<string, number>();

  const used = await tx.orderItem.groupBy({
    by: ['tierId'],
    where: {
      tierId: { in: ids },
      order: {
        OR: [
          { status: 'CONFIRMED' },
          { status: 'PENDING', hold: { is: { expiresAt: { gt: now }, releasedAt: null } } },
        ],
      },
    },
    _sum: { quantity: true },
  });
  return new Map(used.map(({ tierId, _sum }) => [tierId, _sum.quantity ?? 0]));
}

function listedAt(now: Date) {
  return Prisma.sql`e.status = 'PUBLISHED' AND (e."publishAt" IS NULL OR e."publishAt" <= ${now}) AND e."startsAt" > ${now}`;
}

export async function listCatalogue(input: Query): Promise<CatalogPage> {
  const now = new Date();
  const city = input.city?.toLowerCase();
  const q = input.q?.toLowerCase();
  const filters = [listedAt(now)];
  if (input.domain) filters.push(Prisma.sql`e.category = ${domains[input.domain]}::"EventCategory"`);
  if (city) filters.push(Prisma.sql`lower(v.city) = ${city}`);
  if (input.category) filters.push(Prisma.sql`COALESCE(e.editorial ->> 'category', initcap(e.category::text)) = ${input.category}`);
  if (input.ids) filters.push(Prisma.sql`e.id IN (${Prisma.join(input.ids)})`);
  if (q) filters.push(Prisma.sql`
    strpos(lower(concat_ws(' ', e.title, e.description, v.name, v.city, e.editorial ->> 'category', e.editorial ->> 'conferenceDetails')), ${q}) > 0
  `);

  return db.$transaction(async (tx) => {
    const ids = await tx.$queryRaw<{ id: string }[]>`
      SELECT e.id FROM "Event" e
      JOIN "Venue" v ON v.id = e."venueId"
      LEFT JOIN LATERAL (
        SELECT min(t."unitPriceMinor") AS min_price FROM "TicketTier" t WHERE t."eventId" = e.id
      ) pricing ON true
      WHERE ${Prisma.join(filters, ' AND ')}
      ORDER BY ${ordering[input.sort]}
      LIMIT ${input.limit + 1} OFFSET ${(input.page - 1) * input.limit}
    `;
    const pageIds = ids.slice(0, input.limit).map(({ id }) => id);
    const events = await tx.event.findMany({ where: { id: { in: pageIds } }, include: includePublic });
    const used = await availability(tx, events, now);
    const byId = new Map(events.map((event) => [event.id, publicProjection(event, used, now)]));
    return { items: pageIds.map((id) => byId.get(id)!), page: input.page, hasMore: ids.length > input.limit };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function getCatalogueEvent(slug: string): Promise<CatalogEvent | null> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const event = await tx.event.findFirst({
      where: { slug, status: 'PUBLISHED', OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
      include: includePublic,
    });
    if (!event) return null;
    return publicProjection(event, await availability(tx, [event], now), now);
  }, { isolationLevel: 'RepeatableRead' });
}

export async function catalogueFilters(domain?: z.infer<typeof domainInput>): Promise<CatalogFilters> {
  const now = new Date();
  const categoryFilter = domain ? Prisma.sql`WHERE e.category = ${domains[domain]}::"EventCategory"` : Prisma.empty;
  const [cities, categories] = await db.$transaction([
    db.$queryRaw<{ value: string }[]>`
      SELECT DISTINCT v.city AS value FROM "Venue" v
      JOIN "Event" e ON v.id = e."venueId" AND ${listedAt(now)}
      ORDER BY value
    `,
    db.$queryRaw<{ value: string }[]>`
      SELECT DISTINCT COALESCE(e.editorial ->> 'category', initcap(e.category::text)) AS value
      FROM "Event" e JOIN "Venue" v ON v.id = e."venueId" AND ${listedAt(now)}
      ${categoryFilter}
      ORDER BY value
    `,
  ]);

  return { cities: cities.map(({ value }) => value), categories: categories.map(({ value }) => value) };
}
