export type EventDomain = 'concerts' | 'sports' | 'theater' | 'conferences';
export type CatalogSort = 'popular' | 'date' | 'price-asc' | 'price-desc';

export interface CatalogTier {
  id: string;
  name: string;
  mode: 'GENERAL_ADMISSION' | 'ASSIGNED';
  currency: string;
  unitPriceMinor: number;
  capacity: number;
  available: number;
}

export interface CatalogEvent {
  id: string;
  slug: string;
  domain: EventDomain;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  timeZone: string;
  imageUrl: string | null;
  isSynthetic: boolean;
  isBookable: boolean;
  city: string;
  country: string;
  venue: string;
  editorial: unknown;
  tiers: CatalogTier[];
}

export interface CatalogPage {
  items: CatalogEvent[];
  page: number;
  hasMore: boolean;
}

export interface CatalogFilters {
  cities: string[];
  categories: string[];
}
