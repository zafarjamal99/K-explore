import { Request, Response } from 'express';
import { z } from 'zod';
import { HttpError } from '../middleware/http';
import { catalogueFilters, catalogueQuery, domainInput, getCatalogueEvent, listCatalogue, slugInput } from '../services/catalogue';

export const listEvents = async (req: Request, res: Response) => {
  const data = await listCatalogue(catalogueQuery.parse(req.query));
  res.json({ success: true, data });
};

export const getFilters = async (req: Request, res: Response) => {
  const { domain } = z.object({ domain: domainInput.optional() }).strict().parse(req.query);
  res.json({ success: true, data: await catalogueFilters(domain) });
};

export const getEvent = async (req: Request, res: Response) => {
  const data = await getCatalogueEvent(slugInput.parse(req.params.slug));
  if (!data) throw new HttpError(404, 'Event not found');
  res.json({ success: true, data });
};
