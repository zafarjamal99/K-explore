import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createTourDate, getArtistProfile, getTourDates } from '../controllers/artist.controller';
import { listInquiries, submitBookingInquiry, submitContactForm, updateInquiry } from '../controllers/forms.controller';
import { getLiveStreamStatus, getMediaGallery } from '../controllers/media.controller';
import { getProfile, login, logout, register, updateProfile } from '../controllers/auth.controller';
import { getEvent, getFilters, listEvents } from '../controllers/catalogue.controller';
import { cancelOrderHold, createReservation, getReservation, listReservations, listSeats } from '../controllers/booking.controller';
import {
  changeEventStatus, createEvent, createEventTier, createOrganizer, createVenue, listOrganizerEvents,
  listOrganizers, listVenues, updateEvent,
} from '../controllers/organizer.controller';
import { requireRole, requireSession } from '../middleware/auth';
import { route } from '../middleware/http';

const router = Router();

const admins = requireRole('ADMIN', 'SUPER_ADMIN');
const managers = requireRole('ORGANIZER', 'ADMIN', 'SUPER_ADMIN');
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts. Try again later.' },
});

router.use('/auth', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.post('/auth/register', authLimiter, route(register));
router.post('/auth/login', authLimiter, route(login));
router.post('/auth/logout', route(logout));
router.get('/auth/me', requireSession, getProfile);
router.patch('/auth/me', requireSession, route(updateProfile));

router.get('/events', route(listEvents));
router.get('/events/filters', route(getFilters));
router.get('/events/:slug', route(getEvent));
router.get('/events/:slug/tiers/:tierId/seats', route(listSeats));

router.use('/orders', requireSession);
router.post('/orders', route(createReservation));
router.get('/orders', route(listReservations));
router.get('/orders/:id', route(getReservation));
router.post('/orders/:id/cancel', route(cancelOrderHold));

router.post('/admin/organizers', requireSession, admins, route(createOrganizer));
router.use('/organizer', requireSession, managers);
router.get('/organizer/organizations', route(listOrganizers));
router.get('/organizer/venues', route(listVenues));
router.post('/organizer/venues', route(createVenue));
router.get('/organizer/events', route(listOrganizerEvents));
router.post('/organizer/events', route(createEvent));
router.patch('/organizer/events/:id', route(updateEvent));
router.patch('/organizer/events/:id/status', route(changeEventStatus));
router.post('/organizer/events/:id/tiers', route(createEventTier));

router.get('/artists/:slug', route(getArtistProfile));
router.get('/tours', route(getTourDates));
router.post('/tours', requireSession, admins, route(createTourDate));
router.get('/media', route(getMediaGallery));
router.get('/live', route(getLiveStreamStatus));
router.post('/forms/booking', route(submitBookingInquiry));
router.post('/forms/contact', route(submitContactForm));
router.get('/admin/inquiries', requireSession, admins, route(listInquiries));
router.patch('/admin/inquiries/:id', requireSession, admins, route(updateInquiry));

export default router;
