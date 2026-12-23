import { Request, Response } from 'express';
import { db } from '../db';

export const getMediaGallery = async (_req: Request, res: Response) => {
  const data = await db.mediaItem.findMany({
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
  });
  return res.json({ success: true, count: data.length, data });
};

export const getLiveStreamStatus = async (_req: Request, res: Response) => {
  const now = new Date();
  const stream = await db.liveStream.findFirst({
    where: { enabled: true, startsAt: { lte: now }, endsAt: { gt: now } },
    orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
    select: { id: true, title: true, embedUrl: true, startsAt: true, endsAt: true },
  });

  const data = stream ? { ...stream, isLive: true, streamUrl: stream.embedUrl } : { isLive: false };
  return res.json({ success: true, data });
};
