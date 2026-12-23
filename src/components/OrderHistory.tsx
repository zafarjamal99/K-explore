import React, { useState } from 'react';
import type { OrderView } from '../../shared/booking';
import { useApiData } from '../hooks/useApiData';
import { apiData } from '../services/api';
import { formatOrderMoney } from './ReservationDialog';

export default function OrderHistory({ signedIn, onSignIn }: { signedIn: boolean; onSignIn: () => void }) {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState('');
  const orders = useApiData<{ items: OrderView[]; hasMore: boolean }>(signedIn ? '/orders?page=' + page : null);

  async function cancel(id: string) {
    setBusy(id);
    setError('');
    try {
      await apiData('/orders/' + id + '/cancel', { method: 'POST' });
      orders.retry();
    } catch {
      setError('Could not cancel the reservation.');
    } finally {
      setBusy(undefined);
    }
  }

  if (!signedIn) return <div className="platform-form">
    <p>Sign in to see your reservations and tickets.</p>
    <button className="btn btn-primary" type="button" onClick={onSignIn}>Sign in</button>
  </div>;
  if (orders.status === 'loading') return <p role="status">Loading bookings…</p>;
  if (orders.status === 'error') return <div role="alert">
    <p>Bookings are unavailable.</p><button className="btn btn-secondary" onClick={orders.retry}>Try again</button>
  </div>;

  return <>
    {error && <p role="alert">{error}</p>}
    {orders.data?.items.length === 0 && <p>No bookings yet.</p>}
    {orders.data?.items.map((order) => (
      <article className="platform-list-item" key={order.id}>
        <h4>{order.event.title}</h4>
        <p>{new Date(order.event.startsAt).toLocaleString(undefined, { timeZone: order.event.timeZone })}</p>
        <p>{order.status.toLowerCase()} · {formatOrderMoney(order.totalMinor, order.currency)}</p>
        <p><code>{order.id}</code></p>
        {order.items.map((item) => <p key={item.id}>{item.quantity} × {item.tier.name}{item.seatLabels.length ? ' · ' + item.seatLabels.join(', ') : ''}</p>)}
        {order.status === 'PENDING' && <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => void cancel(order.id)}>
          {busy === order.id ? 'Cancelling…' : 'Cancel reservation'}
        </button>}
      </article>
    ))}
    {(page > 1 || orders.data?.hasMore) && <div className="platform-actions">
      <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <button className="btn btn-secondary btn-sm" disabled={!orders.data?.hasMore} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </>;
}
