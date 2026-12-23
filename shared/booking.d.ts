export interface SeatAvailability {
  id: string;
  section: string;
  row: string;
  label: string;
  available: boolean;
}

export interface OrderView {
  id: string;
  eventId: string;
  event: { title: string; slug: string; startsAt: string; timeZone: string };
  status: 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';
  expiresAt: string | null;
  totalMinor: number;
  feeMinor: number;
  currency: string;
  createdAt: string;
  items: Array<{ id: string; tier: { name: string }; quantity: number; unitPriceMinor: number; seatLabels: string[] }>;
}
