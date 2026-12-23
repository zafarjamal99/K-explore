import { Role } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { db } from '../db';
import { Profile, profileSelect, sessionHash } from '../services/sessions';
import { HttpError } from './http';

declare global {
  namespace Express {
    interface Request {
      actor?: Profile;
    }
  }
}

export function requireSession(req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'no-store');
  const tokenHash = sessionHash(req);
  if (!tokenHash) return next(new HttpError(401, 'Sign in required'));

  db.session.findFirst({
    where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { user: { select: profileSelect } },
  }).then((session) => {
    if (!session) return next(new HttpError(401, 'Sign in required'));
    req.actor = session.user;
    return next();
  }).catch(next);
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.actor) return next(new HttpError(401, 'Sign in required'));
    if (!roles.includes(req.actor.role)) return next(new HttpError(403, 'Access denied'));
    return next();
  };
}
