import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '../db';

const budget = z.union([
  z.number().finite().transform(String),
  z.string(),
]).pipe(z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/))
  .transform((value) => new Prisma.Decimal(value))
  .refine((value) => value.gte(1000), 'Minimum offered budget is $1,000 USD');

const bookingInquiry = z.object({
  artistName: z.string().trim().min(1).max(200),
  promoterName: z.string().trim().min(2).max(120),
  promoterEmail: z.string().trim().email().max(254),
  promoterPhone: z.string().trim().min(7).max(40),
  organization: z.string().trim().max(200).optional(),
  eventDate: z.string().date(),
  venueName: z.string().trim().min(2).max(200),
  cityCountry: z.string().trim().min(2).max(200),
  capacity: z.number().int().min(50).max(1_000_000),
  offeredBudgetUsd: budget,
  eventDetails: z.string().trim().min(10).max(8000),
}).strict();

const contactSubmission = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  category: z.enum(['General', 'Press & Media', 'Licensing', 'VIP Fan Club']),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(8000),
}).strict();

export const submitBookingInquiry = async (req: Request, res: Response) => {
  const data = bookingInquiry.parse(req.body);
  const inquiry = await db.bookingInquiry.create({ data, select: { id: true, status: true, createdAt: true } });
  return res.status(201).json({ success: true, inquiry });
};

export const submitContactForm = async (req: Request, res: Response) => {
  const data = contactSubmission.parse(req.body);
  const submission = await db.contactSubmission.create({ data, select: { id: true, createdAt: true } });
  return res.status(201).json({ success: true, submission });
};
