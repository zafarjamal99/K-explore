import React, { useState } from 'react';
import type { CatalogEvent } from '../../shared/catalogue';
import type { OrderView, SeatAvailability } from '../../shared/booking';
import { useApiData } from '../hooks/useApiData';
import { apiData, ApiError } from '../services/api';
import PlatformDialog from './PlatformDialog';

export function formatOrderMoney(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount / 100);
}

export default function ReservationDialog({
  event, onClose, onOrder,
}: { event: CatalogEvent; onClose: () => void; onOrder: () => void }) {
  const [tierId, setTierId] = useState(event.tiers.find(({ available }) => available > 0)?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [order, setOrder] = useState<OrderView>();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const tier = event.tiers.find(({ id }) => id === tierId);
  const assigned = tier?.mode === 'ASSIGNED';
  const max = Math.min(tier?.available ?? 0, 10);
  const count = assigned ? selected.length : quantity;
  const seats = useApiData<SeatAvailability[]>(assigned ? `/events/${event.slug}/tiers/${tier.id}/seats` : null);

  function changeSelection() {
    setKey(crypto.randomUUID());
    setError('');
  }

  async function reserve(submitEvent: React.FormEvent) {
    submitEvent.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await apiData<OrderView>('/orders', {
        method: 'POST', headers: { 'Idempotency-Key': key },
        body: { eventId: event.id, tierId, quantity: count, seatIds: selected },
      });
      setOrder(saved);
      onOrder();
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Could not reserve tickets. Try again.');
      if (error instanceof ApiError && error.status === 409) seats.retry();
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      setOrder(await apiData<OrderView>(`/orders/${order.id}/cancel`, { method: 'POST' }));
      onOrder();
    } catch {
      setError('Could not cancel your reservation. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PlatformDialog title={`Reserve tickets for ${event.title}`} onClose={onClose}>
      {error && <p role="alert">{error}</p>}
      {event.isSynthetic && <p>Demo event</p>}
      {order ? <div className="platform-form">
        <p role="status">Reservation {order.status.toLowerCase()}.</p>
        <p>Order <code>{order.id}</code></p>
        <p>Total {formatOrderMoney(order.totalMinor, order.currency)}</p>
        {order.status === 'PENDING' && <>
          {order.expiresAt && <p>Hold expires at {new Date(order.expiresAt).toLocaleTimeString()}.</p>}
          <p>Payment and ticket issuance are currently unavailable.</p>
          <button type="button" className="btn btn-secondary" onClick={cancel} disabled={busy}>Cancel reservation</button>
        </>}
      </div> : (
        <form className="platform-form" onSubmit={reserve}>
          <label>Ticket tier<select value={tierId} onChange={(change) => {
            setTierId(change.target.value);
            setQuantity(1);
            setSelected([]);
            changeSelection();
          }}>{event.tiers.map((entry) => (
            <option key={entry.id} value={entry.id} disabled={!entry.available}>{entry.name} · {formatOrderMoney(entry.unitPriceMinor, entry.currency)}</option>
          ))}</select></label>
          {assigned ? <>
            {seats.status === 'loading' && <p role="status">Loading seats…</p>}
            {seats.status === 'error' && <p role="alert">Seat availability could not be loaded.</p>}
            <div className="platform-actions" role="group" aria-label="Available seats">
              {seats.data?.map((seat) => {
                const checked = selected.includes(seat.id);
                return <button type="button" key={seat.id} aria-pressed={checked}
                  disabled={!checked && (!seat.available || selected.length >= max)}
                  className={checked ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                  onClick={() => {
                    setSelected(checked ? selected.filter((id) => id !== seat.id) : [...selected, seat.id]);
                    changeSelection();
                  }}
                >{seat.section} {seat.row} {seat.label}</button>;
              })}
            </div>
          </> : <label>Quantity<input type="number" min={1} max={max} value={quantity} required
            onChange={(change) => { setQuantity(Number(change.target.value)); changeSelection(); }} /></label>}
          <p>Seats are held for up to ten minutes. Your reservation total is set by the server.</p>
          <button className="btn btn-primary" disabled={busy || !tier || count < 1 || count > max || (assigned && seats.status !== 'ready')}>
            {busy ? 'Reserving…' : 'Reserve tickets'}
          </button>
        </form>
      )}
    </PlatformDialog>
  );
}
