import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { CookieOptions, Request, Response } from 'express';

const secure = process.env.NODE_ENV === 'production';
const cookieName = secure ? '__Host-kx_session' : 'kx_session';
const cookieOptions: CookieOptions = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
const lifetimeMs = 7 * 24 * 60 * 60 * 1000;

export const profileSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  verifiedAt: true,
} satisfies Prisma.UserSelect;

export type Profile = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

export function sessionHash(req: Request) {
  const pairs = (req.get('cookie') ?? '').split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${cookieName}=`));
  if (pairs.length !== 1) return undefined;
  const token = pairs[0].slice(cookieName.length + 1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(db: Prisma.TransactionClient, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  await db.session.create({ data: { userId, tokenHash, expiresAt: new Date(Date.now() + lifetimeMs) } });
  return token;
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetimeMs });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(cookieName, cookieOptions);
}
