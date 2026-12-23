import type { CatalogEvent } from '../../shared/catalogue';
import type { DomainEvent, TicketTier } from '../types';

interface Editorial extends Partial<Pick<DomainEvent,
  'category' | 'thumbnailUrl' | 'galleryImages' | 'doorsOpenTime' | 'ageRestriction' | 'language' |
  'durationFormatted' | 'isFeatured' | 'isTrending' | 'concertDetails' | 'conferenceDetails' |
  'sportsDetails' | 'theaterDetails'
>> {
  tiers?: Array<Pick<TicketTier, 'id' | 'description' | 'perks' | 'color'>>;
}

export function toDomainEvent(event: CatalogEvent): DomainEvent {
  const editorial: Editorial = event.editorial && typeof event.editorial === 'object' ? event.editorial : {};
  const tiers = event.tiers.map(({ id, name, capacity, available, unitPriceMinor }) => {
    const details = editorial.tiers?.find((tier) => tier.id === id);
    return {
      id, name, capacity, available, price: unitPriceMinor / 100,
      description: details?.description ?? '',
      perks: details?.perks ?? [],
      color: details?.color,
    };
  });

  return {
    id: event.id, slug: event.slug, title: event.title, domain: event.domain, description: event.description,
    startDateTime: event.startsAt, timeZone: event.timeZone, isSynthetic: event.isSynthetic,
    city: event.city, country: event.country, venue: event.venue,
    coverImage: event.imageUrl ?? '', thumbnailUrl: editorial.thumbnailUrl ?? event.imageUrl ?? '',
    category: editorial.category ?? event.domain[0].toUpperCase() + event.domain.slice(1),
    doorsOpenTime: editorial.doorsOpenTime,
    galleryImages: editorial.galleryImages ?? [],
    ageRestriction: editorial.ageRestriction ?? '',
    language: editorial.language ?? '',
    durationFormatted: editorial.durationFormatted ?? '',
    minPrice: tiers.length ? Math.min(...tiers.map((tier) => tier.price)) : 0,
    maxPrice: tiers.length ? Math.max(...tiers.map((tier) => tier.price)) : 0,
    isFeatured: editorial.isFeatured,
    isTrending: editorial.isTrending,
    concertDetails: editorial.concertDetails,
    sportsDetails: editorial.sportsDetails,
    theaterDetails: editorial.theaterDetails,
    conferenceDetails: editorial.conferenceDetails,
    ticketTiers: tiers,
  };
}
