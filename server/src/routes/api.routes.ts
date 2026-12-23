import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { getArtistProfile, getTourDates } from '../controllers/artist.controller';
import { submitBookingInquiry, submitContactForm } from '../controllers/forms.controller';
import { getLiveStreamStatus, getMediaGallery } from '../controllers/media.controller';

const router = Router();

function route(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}

const authorizationUnavailable: RequestHandler = (_req, res) => {
  res.status(503).json({ success: false, error: 'This operation is unavailable' });
};

router.get('/artists/:slug', route(getArtistProfile));
router.get('/tours', route(getTourDates));
router.post('/tours', authorizationUnavailable);
router.get('/media', route(getMediaGallery));
router.get('/live', route(getLiveStreamStatus));
router.post('/forms/booking', route(submitBookingInquiry));
router.post('/forms/contact', route(submitContactForm));
router.get('/admin/inquiries', authorizationUnavailable);
router.patch('/admin/inquiries/:id', authorizationUnavailable);

export default router;
