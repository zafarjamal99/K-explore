import 'dotenv/config';
import { EventCategory, Prisma, PrismaClient } from '@prisma/client';
import { ARTIST_PROFILE } from '../../src/data/artistData';
import { MULTI_DOMAIN_EVENTS } from '../../src/data/multiDomainData';

const cities: Record<string, string> = {
  Mumbai: 'Asia/Kolkata',
  'New Delhi': 'Asia/Kolkata',
  Bengaluru: 'Asia/Kolkata',
  London: 'Europe/London',
  Singapore: 'Asia/Singapore',
  'New York': 'America/New_York',
  Boston: 'America/New_York',
  Paris: 'Europe/Paris',
  Berlin: 'Europe/Berlin',
  Tokyo: 'Asia/Tokyo',
  Sydney: 'Australia/Sydney',
  'Los Angeles': 'America/Los_Angeles',
};

const categories = {
  concerts: EventCategory.CONCERTS,
  sports: EventCategory.SPORTS,
  theater: EventCategory.THEATER,
  conferences: EventCategory.CONFERENCES,
};

const dayMilliseconds = 86_400_000;
const demoStart = (Math.floor(Date.now() / dayMilliseconds) + 14) * dayMilliseconds;
const fixtureStart = Date.parse('2026-11-28T00:00:00Z');

function demoDate(iso: string, timeZone = 'UTC') {
  const shifted = demoStart + Date.parse(iso.endsWith('Z') ? iso : `${iso}Z`) - fixtureStart;
  const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
  const offsetAt = (time: number) => {
    const zone = offsetFormat.formatToParts(time).find((part) => part.type === 'timeZoneName')?.value;
    if (zone === 'GMT') return 0;
    const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(zone ?? '');
    if (!match) throw new Error(`Cannot resolve fixture time zone ${timeZone}`);
    const [, sign, hours, minutes] = match;
    return (sign === '+' ? 1 : -1) * (Number(hours) * 60 + Number(minutes)) * 60_000;
  };
  return new Date(shifted - offsetAt(shifted - offsetAt(shifted)));
}

function validateDemoTarget() {
  if (process.env.APP_ENV !== 'demo' || !process.env.DATABASE_URL) {
    throw new Error('Demo seeding requires APP_ENV=demo and a dedicated demo DATABASE_URL');
  }
  const target = new URL(process.env.DATABASE_URL);
  if (!decodeURIComponent(target.pathname).endsWith('_demo')) {
    throw new Error('Demo seeding requires a database name ending in _demo');
  }
}

async function seed(tx: Prisma.TransactionClient) {
  // Serialize concurrent runs. Upserts leave existing demo edits and bookings intact.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(141733845)`;
  const { albums, tours, media, posts, currentTourName, ...artist } = ARTIST_PROFILE;
  await tx.artist.upsert({ where: { id: artist.id }, create: artist, update: {} });

  for (const { tracks, ...album } of albums) {
    await tx.album.upsert({ where: { id: album.id }, create: { ...album, artistId: artist.id }, update: {} });
    for (const track of tracks) {
      await tx.track.upsert({ where: { id: track.id }, create: { ...track, albumId: album.id }, update: {} });
    }
  }

  for (const fixture of tours) {
    const { eventDate, ...date } = fixture;
    await tx.tour.upsert({
      where: { id: date.tourId },
      create: { id: date.tourId, artistId: artist.id, title: currentTourName, year: new Date(demoStart).getUTCFullYear() },
      update: {},
    });
    await tx.tourDate.upsert({
      where: { id: date.id },
      create: { ...date, eventDate: demoDate(eventDate, cities[date.city]), timeZone: cities[date.city], ticketUrl: null, vipTicketUrl: null },
      update: {},
    });
  }

  for (const item of media) {
    await tx.mediaItem.upsert({
      where: { id: item.id },
      create: { ...item, artistId: artist.id, url: item.type === 'IMAGE' ? item.url : null },
      update: {},
    });
  }
  for (const post of posts) {
    await tx.blogPost.upsert({ where: { id: post.id }, create: { ...post, artistId: artist.id }, update: {} });
  }

  const organizer = await tx.organizer.upsert({
    where: { slug: 'k-explore-demo' },
    create: { slug: 'k-explore-demo', name: 'K Explore Demo', isSynthetic: true },
    update: {},
  });

  for (const fixture of MULTI_DOMAIN_EVENTS) {
    const {
      id, slug, title, domain, city, country, venue, startDateTime, description,
      coverImage, ticketTiers, minPrice, maxPrice, highlightVideoUrl, concertDetails, ...editorial
    } = fixture;
    const venueSlug = `${city}-${venue}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
    const venueRecord = await tx.venue.upsert({
      where: { slug: venueSlug },
      create: { slug: venueSlug, name: venue, city, country },
      update: {},
    });
    const { audioSampleUrl, ...concert } = concertDetails ?? {};
    await tx.event.upsert({
      where: { id },
      create: {
        id, slug, title, description, venueId: venueRecord.id, organizerId: organizer.id,
        artistId: id === 'cn-solstice-tour' ? artist.id : null,
        category: categories[domain], status: 'PUBLISHED', startsAt: demoDate(startDateTime),
        timeZone: cities[city], imageUrl: coverImage, isSynthetic: true,
        editorial: {
          ...editorial,
          ...(concertDetails ? { concertDetails: concert } : {}),
          tiers: ticketTiers.map(({ id: tierId, description: text, perks, color }) => ({
            id: `${id}-${tierId}`, description: text, perks, ...(color ? { color } : {}),
          })),
        },
      },
      update: {},
    });

    for (const tier of ticketTiers) {
      const tierId = `${id}-${tier.id}`;
      const unitPriceMinor = new Prisma.Decimal(String(tier.price)).times(100);
      if (!unitPriceMinor.isInteger()) throw new Error(`Invalid USD price for ${tierId}`);
      await tx.ticketTier.upsert({
        where: { id: tierId },
        create: {
          id: tierId, eventId: id, name: tier.name, capacity: tier.capacity,
          mode: 'GENERAL_ADMISSION', currency: 'USD', unitPriceMinor: unitPriceMinor.toNumber(),
        },
        update: {},
      });
    }
  }
}

async function main() {
  validateDemoTarget();
  const db = new PrismaClient();
  try {
    await db.$transaction(seed, { timeout: 30_000 });
    console.log('Demo fixtures are present.');
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: Error) => {
  console.error(error instanceof Prisma.PrismaClientInitializationError ? error.name : error.message);
  process.exitCode = 1;
});
