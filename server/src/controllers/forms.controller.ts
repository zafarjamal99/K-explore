import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '../db';
import { HttpError } from '../middleware/http';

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

export const listInquiries = async (req: Request, res: Response) => {
  const { page, limit } = z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }).strict().parse(req.query);
  const data = await db.bookingInquiry.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * limit,
    take: limit,
  });
  return res.json({ success: true, count: data.length, page, limit, data });
};

export const updateInquiry = async (req: Request, res: Response) => {
  const id = z.string().uuid().parse(req.params.id);
  const { status } = z.object({ status: z.enum(['PENDING', 'REVIEWING', 'ACCEPTED', 'DECLINED']) }).strict().parse(req.body);
  const actorId = req.actor!.id;
  try {
    const data = await db.$transaction(async (tx) => {
      const inquiry = await tx.bookingInquiry.update({ where: { id }, data: { status } });
      await tx.auditLog.create({ data: { actorId, action: 'inquiry.status_updated', entityType: 'BookingInquiry', entityId: id } });
      return inquiry;
    });
    return res.json({ success: true, data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new HttpError(404, 'Inquiry not found');
    }
    throw error;
  }
};
