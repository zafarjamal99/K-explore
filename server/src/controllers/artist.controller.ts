import { Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db';
import { HttpError } from '../middleware/http';

export const getArtistProfile = async (req: Request, res: Response) => {
  const artist = await db.artist.findUnique({
    where: { slug: req.params.slug },
    include: {
      albums: { include: { tracks: { orderBy: { trackNumber: 'asc' } } }, orderBy: { releaseDate: 'desc' } },
      tours: { include: { dates: { orderBy: { eventDate: 'asc' } } }, orderBy: [{ year: 'desc' }, { id: 'asc' }] },
      media: { orderBy: { id: 'asc' } },
      posts: { orderBy: { date: 'desc' } },
    },
  });

  if (!artist) return res.status(404).json({ success: false, error: 'Artist not found' });

  const { tours, ...profile } = artist;
  const now = new Date();
  return res.json({
    success: true,
    data: {
      ...profile,
      currentTourName: tours[0]?.title ?? null,
      tours: tours.flatMap((tour) => tour.dates).map((date) => ({
        ...date,
        isUpcoming: date.eventDate >= now,
      })),
    },
  });
};

export const getTourDates = async (req: Request, res: Response) => {
  const { region } = req.query;
  const dates = await db.tourDate.findMany({
    where: typeof region === 'string' && region !== 'All'
      ? { region: { equals: region, mode: 'insensitive' } }
      : undefined,
    orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
  });

  const now = new Date();
  return res.json({
    success: true,
    count: dates.length,
    data: dates.map((date) => ({ ...date, isUpcoming: date.eventDate >= now })),
  });
};

const timeZone = z.string().max(100).refine((value) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Use a supported time zone');
const httpsUrl = z.string().max(2000).url().refine((value) => /^https:\/\//i.test(value));
const label = z.string().trim().min(1).max(200);
const tourDateInput = z.object({
  tourId: label,
  venue: label,
  city: label,
  state: label.optional(),
  country: label,
  region: z.enum(['North America', 'Europe', 'Asia Pacific', 'Latin America']),
  eventDate: z.string().datetime({ offset: true }).transform((value) => new Date(value)),
  timeZone,
  doorTime: z.string().trim().max(30).optional(),
  showTime: z.string().trim().max(30).optional(),
  ticketStatus: z.enum(['ON_SALE', 'SOLD_OUT', 'CANCELLED', 'POSTPONED', 'FREE_RSVP']).default('ON_SALE'),
  ticketUrl: httpsUrl.optional(),
  vipTicketUrl: httpsUrl.optional(),
}).strict();

export const createTourDate = async (req: Request, res: Response) => {
  const input = tourDateInput.parse(req.body);
  const actorId = req.actor!.id;
  const isUpcoming = input.eventDate >= new Date();
  const date = await db.$transaction(async (tx) => {
    if (!await tx.tour.findUnique({ where: { id: input.tourId }, select: { id: true } })) {
      throw new HttpError(404, 'Tour not found');
    }
    const date = await tx.tourDate.create({ data: { ...input, isUpcoming } });
    await tx.auditLog.create({ data: { actorId, action: 'tour_date.created', entityType: 'TourDate', entityId: date.id } });
    return date;
  });
  return res.status(201).json({ success: true, data: date });
};
