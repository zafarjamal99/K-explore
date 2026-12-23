import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db';
import { HttpError } from '../middleware/http';
import { hashPassword, verifyPassword } from '../services/passwords';
import {
  clearSessionCookie, createSession, profileSelect, sessionHash, setSessionCookie,
} from '../services/sessions';

const email = z.string().trim().toLowerCase().email().max(254);
const name = z.string().trim().min(2).max(120);
const credentials = z.object({ email, password: z.string().min(1).max(128) }).strict();
export const registrationInput = credentials.extend({
  name,
  password: z.string().min(15).max(128),
});

export const register = async (req: Request, res: Response) => {
  const input = registrationInput.parse(req.body);
  const passwordHash = await hashPassword(input.password);
  const tokenHash = sessionHash(req);
  try {
    const { user, token } = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: input.email, name: input.name, passwordHash },
        select: profileSelect,
      });
      if (tokenHash) {
        await tx.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return { user, token: await createSession(tx, user.id) };
    });
    setSessionCookie(res, token);
    res.status(201).json({ success: true, data: user });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'Unable to register with these details');
    }
    throw error;
  }
};

export const login = async (req: Request, res: Response) => {
  const input = credentials.parse(req.body);
  const user = await db.user.findUnique({
    where: { email: input.email },
    select: { ...profileSelect, passwordHash: true },
  });
  if (!(await verifyPassword(input.password, user?.passwordHash)) || !user) {
    throw new HttpError(401, 'Email or password is incorrect');
  }
  const tokenHash = sessionHash(req);
  const token = await db.$transaction(async (tx) => {
    if (tokenHash) {
      await tx.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return createSession(tx, user.id);
  });
  setSessionCookie(res, token);
  const { passwordHash, ...profile } = user;
  return res.json({ success: true, data: profile });
};

export const logout = async (req: Request, res: Response) => {
  const tokenHash = sessionHash(req);
  if (tokenHash) {
    await db.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  clearSessionCookie(res);
  res.status(204).end();
};

export const getProfile = (req: Request, res: Response) => {
  res.json({ success: true, data: req.actor });
};

export const updateProfile = async (req: Request, res: Response) => {
  const data = z.object({ name }).strict().parse(req.body);
  const user = await db.user.update({ where: { id: req.actor!.id }, data, select: profileSelect });
  res.json({ success: true, data: user });
};
