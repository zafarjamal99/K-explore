import { Request, Response } from 'express';
import { z } from 'zod';
import { cancelReservation, getOrder, listOrders, publicSeats, reservationInput, reserve } from '../services/booking';
import { slugInput } from '../services/catalogue';

export const createReservation = async (req: Request, res: Response) => {
  const key = z.string().min(16).max(120).regex(/^[A-Za-z0-9-]+$/).parse(req.get('Idempotency-Key'));
  const result = await reserve(req.actor!.id, key, reservationInput.parse(req.body));
  res.status(result.created ? 201 : 200).json({ success: true, data: result.data });
};

export const getReservation = async (req: Request, res: Response) => {
  const data = await getOrder(req.actor!.id, z.string().uuid().parse(req.params.id));
  res.json({ success: true, data });
};

export const listReservations = async (req: Request, res: Response) => {
  const { page } = z.object({ page: z.coerce.number().int().min(1).max(1000).default(1) }).strict().parse(req.query);
  res.json({ success: true, data: await listOrders(req.actor!.id, page) });
};

export const cancelOrderHold = async (req: Request, res: Response) => {
  const data = await cancelReservation(req.actor!.id, z.string().uuid().parse(req.params.id));
  res.json({ success: true, data });
};

export const listSeats = async (req: Request, res: Response) => {
  const data = await publicSeats(slugInput.parse(req.params.slug), z.string().max(150).parse(req.params.tierId));
  res.json({ success: true, data });
};
