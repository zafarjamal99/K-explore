import { Request, Response } from 'express';
import { db } from '../db';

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
