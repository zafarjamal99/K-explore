import React, { useState } from 'react';
import { apiData, ApiError } from '../services/api';
import { useApiData } from '../hooks/useApiData';
import PlatformDialog from './PlatformDialog';
import type { AccountProfile } from './AccountDialog';

type Status = 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'ARCHIVED';
interface Venue { id: string; name: string; city: string; country: string }
interface Organizer { id: string; name: string }
interface ManagedEvent {
  id: string;
  organizerId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  status: Status;
  startsAt: string;
  endsAt: string | null;
  publishAt: string | null;
  timeZone: string;
  imageUrl: string | null;
  venue: Venue;
  editorial: { category?: string } | null;
  tiers: { id: string; name: string; capacity: number; unitPriceMinor: number }[];
}
interface Inquiry {
  id: string; promoterName: string; promoterEmail: string; venueName: string; eventDate: string;
  offeredBudgetUsd: string; eventDetails: string; status: string;
}

const eventStatuses: Record<Status, Status[]> = {
  DRAFT: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['DRAFT', 'CANCELLED', 'ARCHIVED'],
  CANCELLED: ['ARCHIVED'],
  ARCHIVED: [],
};

export default function OrganizerConsole({ onClose, account }: { onClose: () => void; account: AccountProfile }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [inquiryPage, setInquiryPage] = useState(1);
  const admin = account.role === 'ADMIN' || account.role === 'SUPER_ADMIN';
  const organizers = useApiData<Organizer[]>('/organizer/organizations');
  const venues = useApiData<Venue[]>('/organizer/venues');
  const events = useApiData<{ items: ManagedEvent[]; hasMore: boolean }>(`/organizer/events?page=${page}`);
  const inquiries = useApiData<Inquiry[]>(admin ? `/admin/inquiries?page=${inquiryPage}&limit=25` : null);
  const editing = events.data?.items.find((event) => event.id === editingId);
  const formError = organizers.status === 'error' || venues.status === 'error' || events.status === 'error';

  async function save(path: string, method: 'POST' | 'PATCH', body: object, onSaved: () => void) {
    setBusy(true);
    setNotice(null);
    try {
      await apiData(path, { method, body });
      setNotice({ text: 'Saved.', error: false });
      onSaved();
    } catch (error) {
      setNotice({ text: error instanceof ApiError ? error.message : 'The organizer service is unavailable.', error: true });
    } finally {
      setBusy(false);
    }
  }

  function submitEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const { organizerId, domain, slug, startsAt, endsAt, imageUrl, ...values } = fields;
    const body = {
      ...values,
      startsAt: String(startsAt).trim(),
      endsAt: endsAt ? String(endsAt).trim() : null,
      imageUrl: imageUrl || null,
      ...(editing ? {} : { organizerId, domain, slug }),
    };
    const form = event.currentTarget;
    void save(editing ? `/organizer/events/${editing.id}` : '/organizer/events', editing ? 'PATCH' : 'POST', body, () => {
      if (!editing) form.reset();
      events.retry();
    });
  }

  function submitVenue(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    void save('/organizer/venues', 'POST', Object.fromEntries(new FormData(form)), () => {
      form.reset();
      venues.retry();
    });
  }

  function submitTier(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const seatRows = String(data.get('seats') ?? '').trim().split(/\r?\n/).filter(Boolean);
    const seats = seatRows.map((line) => {
      const [section, row, label] = line.split('/').map((value) => value.trim());
      return { section, row, label };
    });
    if (seats.some((seat) => !seat.section || !seat.row || !seat.label)) {
      setNotice({ text: 'Use section / row / seat on each line.', error: true });
      return;
    }
    void save(`/organizer/events/${id}/tiers`, 'POST', {
      name: data.get('name'), capacity: Number(data.get('capacity')), unitPriceMinor: Number(data.get('price')),
      ...(seats.length ? { seats } : {}),
    }, () => { form.reset(); events.retry(); });
  }

  return (
    <PlatformDialog title="Organizer dashboard" onClose={onClose} wide>
      {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {formError && <p role="alert">Organizer data is unavailable. Close and reopen the dashboard to retry.</p>}
      {admin && (
        <details>
          <summary>Add an organizer</summary>
          <form className="platform-form" onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            void save('/admin/organizers', 'POST', Object.fromEntries(new FormData(form)), () => {
              form.reset();
              organizers.retry();
            });
          }}>
            <label>Name<input name="name" maxLength={200} required /></label>
            <label>Slug<input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required /></label>
            <label>Manager account ID<input name="managerId" required /></label>
            <button className="btn btn-secondary" disabled={busy}>Create organizer</button>
          </form>
        </details>
      )}
      <details>
        <summary>Add a venue</summary>
        <form className="platform-form" onSubmit={submitVenue}>
          <label>Venue name<input name="name" maxLength={200} required /></label>
          <label>Slug<input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required /></label>
          <label>City<input name="city" maxLength={200} required /></label>
          <label>Country<input name="country" maxLength={200} required /></label>
          <button className="btn btn-secondary" disabled={busy}>Save venue</button>
        </form>
      </details>
      <h3>{editing ? 'Edit event' : 'Create an event'}</h3>
      <form key={editing?.id ?? 'new'} className="platform-form" onSubmit={submitEvent}>
        {!editing && <>
          <label>Organizer<select name="organizerId" required><option value="">Select an organizer</option>{organizers.data?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
          <label>Domain<select name="domain"><option value="concerts">Concerts</option><option value="sports">Sports</option><option value="theater">Theater</option><option value="conferences">Conferences</option></select></label>
          <label>Slug<input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required /></label>
        </>}
        <label>Title<input name="title" defaultValue={editing?.title} maxLength={200} required /></label>
        <label>Category<input name="category" defaultValue={editing?.editorial?.category} maxLength={100} required /></label>
        <label>Venue<select name="venueId" defaultValue={editing?.venue.id ?? ''} required><option value="">Select a venue</option>{venues.data?.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.city}</option>)}</select></label>
        <label>Start date and time with offset<input name="startsAt" defaultValue={editing?.startsAt} placeholder="2027-02-12T19:00:00+05:30" required /></label>
        <label>End date and time with offset<input name="endsAt" defaultValue={editing?.endsAt ?? ''} placeholder="2027-02-12T21:00:00+05:30" /></label>
        <label>Venue time zone<input name="timeZone" defaultValue={editing?.timeZone} placeholder="Asia/Kolkata" required /></label>
        <label>Cover image URL<input name="imageUrl" type="url" defaultValue={editing?.imageUrl ?? ''} /></label>
        <label>Description<textarea name="description" defaultValue={editing?.description} minLength={10} maxLength={8000} required /></label>
        <div className="platform-actions">
          <button className="btn btn-primary" disabled={busy || !venues.data?.length || (!editing && !organizers.data?.length)}>{editing ? 'Save changes' : 'Create draft'}</button>
          {editing && <button className="btn btn-secondary" type="button" onClick={() => setEditingId(null)}>Cancel edit</button>}
        </div>
      </form>

      <h3>Your events</h3>
      {events.status === 'loading' && <p role="status">Loading organizer events…</p>}
      {events.status === 'ready' && !events.data.items.length && <p>No events yet.</p>}
      {events.data?.items.map((event) => (
        <article className="platform-list-item" key={event.id}>
          <h4>{event.title}</h4>
          <p>{event.status.toLowerCase()}{event.publishAt && ` · Publishes ${new Date(event.publishAt).toLocaleString()}`}</p>
          <div className="platform-actions">
            {(event.status === 'DRAFT' || event.status === 'PUBLISHED') && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(event.id)}>Edit</button>}
            {eventStatuses[event.status].filter((status) => status !== 'PUBLISHED').map((status) => (
              <button type="button" key={status} className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void save(
                `/organizer/events/${event.id}/status`, 'PATCH', { status }, events.retry,
              )}>{status === 'DRAFT' ? 'Unpublish' : status === 'CANCELLED' ? 'Cancel event' : 'Archive'}</button>
            ))}
          </div>
          {event.tiers.map((tier) => <p key={tier.id}>{tier.name} · {tier.capacity} tickets · {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(tier.unitPriceMinor / 100)}</p>)}
          {event.status === 'DRAFT' && <form className="platform-form" onSubmit={(formEvent) => submitTier(formEvent, event.id)}>
            <label>Tier name<input name="name" maxLength={200} required /></label>
            <label>Capacity<input name="capacity" type="number" min={1} max={100000} required /></label>
            <label>Price in US cents<input name="price" type="number" min={0} max={100000000} required /></label>
            <label>Assigned seats<textarea name="seats" placeholder="Main / A / 1. Leave blank for general admission." /></label>
            <button className="btn btn-secondary btn-sm" disabled={busy}>Add ticket tier</button>
          </form>}
          {(event.status === 'DRAFT' || event.status === 'PUBLISHED') && (
            <form className="platform-form" onSubmit={(formEvent) => {
              formEvent.preventDefault();
              const at = String(new FormData(formEvent.currentTarget).get('publishAt')).trim();
              void save(`/organizer/events/${event.id}/status`, 'PATCH', {
                status: 'PUBLISHED', publishAt: at || null,
              }, events.retry);
            }}>
              <label>Scheduled publication with offset<input name="publishAt" placeholder="Leave blank to publish now" /></label>
              <button className="btn btn-primary btn-sm" disabled={busy || !event.tiers.length}>Publish</button>
            </form>
          )}
        </article>
      ))}
      {(page > 1 || events.data?.hasMore) && <div className="platform-actions">
        <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous events</button>
        <button className="btn btn-secondary btn-sm" disabled={!events.data?.hasMore} onClick={() => setPage(page + 1)}>Next events</button>
      </div>}

      {admin && <>
        <h3>Booking inquiries</h3>
        {inquiries.status === 'loading' && <p role="status">Loading booking inquiries…</p>}
        {inquiries.status === 'error' && <p role="alert">Booking inquiries are unavailable.</p>}
        {inquiries.status === 'ready' && !inquiries.data.length && <p>No booking inquiries.</p>}
        {inquiries.data?.map((entry) => <article className="platform-list-item" key={entry.id}>
          <h4>{entry.promoterName}</h4>
          <p>{entry.promoterEmail} · {entry.venueName} · {entry.eventDate} · {entry.offeredBudgetUsd} USD</p>
          <p>{entry.eventDetails}</p>
          <label>Status<select value={entry.status} disabled={busy} onChange={(event) => void save(
            `/admin/inquiries/${entry.id}`, 'PATCH', { status: event.currentTarget.value }, inquiries.retry,
          )}><option>PENDING</option><option>REVIEWING</option><option>ACCEPTED</option><option>DECLINED</option></select></label>
        </article>)}
        {(inquiryPage > 1 || inquiries.data?.length === 25) && <div className="platform-actions">
          <button className="btn btn-secondary btn-sm" disabled={inquiryPage === 1} onClick={() => setInquiryPage(inquiryPage - 1)}>Previous inquiries</button>
          <button className="btn btn-secondary btn-sm" disabled={inquiries.data?.length !== 25} onClick={() => setInquiryPage(inquiryPage + 1)}>Next inquiries</button>
        </div>}
      </>}
    </PlatformDialog>
  );
}
