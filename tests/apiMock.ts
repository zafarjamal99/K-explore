import { vi } from 'vitest';
import { MULTI_DOMAIN_EVENTS } from '../src/data/multiDomainData';
import type { CatalogEvent } from '../shared/catalogue';

const events: CatalogEvent[] = MULTI_DOMAIN_EVENTS.map((event) => ({
  id: event.id,
  slug: event.slug,
  domain: event.domain,
  title: event.title,
  description: event.description,
  startsAt: event.startDateTime,
  endsAt: null,
  timeZone: 'UTC',
  imageUrl: event.coverImage,
  isSynthetic: true,
  isBookable: true,
  city: event.city,
  country: event.country,
  venue: event.venue,
  editorial: { category: event.category, galleryImages: event.galleryImages },
  tiers: event.ticketTiers.map((tier) => ({
    id: tier.id,
    name: tier.name,
    mode: 'GENERAL_ADMISSION',
    currency: 'USD',
    capacity: tier.capacity,
    available: tier.available,
    unitPriceMinor: tier.price * 100,
  })),
}));

function json(body: object, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

export function installApiMock() {
  const mock = vi.fn(async (input: string | URL | Request, request?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost:5173');
    const domain = url.searchParams.get('domain');
    const domainEvents = events.filter((event) => !domain || event.domain === domain);
    switch (url.pathname) {
      case '/api/events/filters':
        return json({ success: true, data: {
          cities: [...new Set(events.map((event) => event.city))],
          categories: [...new Set(domainEvents.map((event) => (event.editorial as { category: string }).category))],
        } });
      case '/api/events': {
        const term = url.searchParams.get('q')?.toLowerCase() ?? '';
        const ids = url.searchParams.get('ids')?.split(',');
        const city = url.searchParams.get('city');
        const items = domainEvents.filter((event) =>
          (!city || event.city === city) &&
          (!ids || ids.includes(event.id)) &&
          [event.title, event.venue, event.description].some((value) => value.toLowerCase().includes(term))
        );
        return json({ success: true, data: { items, page: 1, hasMore: false } });
      }
      case '/api/auth/me':
        return json({ success: false, error: 'Sign in required' }, 401);
      case '/api/forms/contact':
        return json({ success: true, submission: { id: 'contact-test' } }, 201);
      case '/api/forms/booking':
        return json({ success: true, inquiry: { id: 'inquiry-test', createdAt: '2026-12-24T00:00:00Z', status: 'PENDING' } }, 201);
      default: {
        const item = events.find((event) => url.pathname === '/api/events/' + event.slug);
        return item ? json({ success: true, data: item }) : json({ success: false, error: 'Not found' }, 404);
      }
    }
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
