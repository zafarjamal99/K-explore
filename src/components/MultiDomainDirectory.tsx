import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Music,
  Trophy,
  Theater,
  Briefcase,
  SlidersHorizontal,
  ArrowUpDown,
  X,
  Heart,
} from 'lucide-react';
import { DomainEvent, EventDomain, CurrencyCode } from '../types';
import type { CatalogEvent, CatalogPage, CatalogSort } from '../../shared/catalogue';
import { useApiData } from '../hooks/useApiData';
import { toDomainEvent } from '../services/catalogue';
import MultiDomainEventCard from './MultiDomainEventCard';
import EventDetailModal from './EventDetailModal';
import ReservationDialog from './ReservationDialog';

interface MultiDomainDirectoryProps {
  categories: string[];
  activeDomain: EventDomain;
  selectedCity: string;
  currency: CurrencyCode;
  searchQuery: string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  favorites?: string[];
  onToggleBookmark?: (event: DomainEvent) => void;
  signedIn: boolean;
  onSignIn: () => void;
}

export default function MultiDomainDirectory({
  categories,
  activeDomain,
  selectedCity,
  currency,
  searchQuery,
  showToast,
  favorites = [],
  onToggleBookmark,
  signedIn,
  onSignIn,
}: MultiDomainDirectoryProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<CatalogSort>('popular');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [pagination, setPagination] = useState({ key: '', page: 1 });
  const [inspectingSlug, setInspectingSlug] = useState<string | null>(null);
  const [reserveEvent, setReserveEvent] = useState<CatalogEvent | null>(null);
  const [videoModal, setVideoModal] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    const openLinkedEvent = () => {
      const match = /^#event\/([a-z0-9-]+)$/.exec(window.location.hash);
      if (match) setInspectingSlug(match[1]);
    };
    openLinkedEvent();
    window.addEventListener('hashchange', openLinkedEvent);
    return () => window.removeEventListener('hashchange', openLinkedEvent);
  }, []);

  function closeDetails() {
    if (window.location.hash === '#event/' + inspectingSlug) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setInspectingSlug(null);
  }

  const query = new URLSearchParams({ domain: activeDomain, sort: sortBy });
  if (selectedCity !== 'All Cities') query.set('city', selectedCity);
  if (selectedCategory !== 'All') query.set('category', selectedCategory);
  if (searchQuery.trim()) query.set('q', searchQuery.trim());
  if (showFavoritesOnly && favorites.length) query.set('ids', favorites.slice(0, 50).join(','));
  const key = query.toString();
  const page = key === pagination.key ? pagination.page : 1;
  query.set('page', String(page));
  const catalog = useApiData<CatalogPage>(showFavoritesOnly && !favorites.length ? null : '/events?' + query);
  const detail = useApiData<CatalogEvent>(inspectingSlug ? '/events/' + encodeURIComponent(inspectingSlug) : null);
  const filteredEvents = catalog.data?.items.map(toDomainEvent) ?? [];

  const domainDescriptions: Record<EventDomain, { title: string; subtitle: string; icon: React.ReactNode }> = {
    concerts: {
      title: 'Concerts, Arena Tours & Classical Galas',
      subtitle: 'Official K Explore live concert discovery. Explore world-class stadium tours, intimate jazz lounges, and orchestral acoustics.',
      icon: <Music size={22} style={{ color: 'var(--color-champagne)' }} />,
    },
    sports: {
      title: 'Stadium Sports, Derbies & Motorsports',
      subtitle: 'Experience live football championships, international T20 cricket, and street-circuit motorsport grand prix under stadium floodlights.',
      icon: <Trophy size={22} style={{ color: 'var(--color-champagne)' }} />,
    },
    theater: {
      title: 'Broadway Revivals, Musicals & Classical Theater',
      subtitle: 'Live West End dramas, timeless Shakespearean revivals, and Broadway-scale musicals with world-renowned repertory troupes.',
      icon: <Theater size={22} style={{ color: 'var(--color-champagne)' }} />,
    },
    conferences: {
      title: 'Tech Summits, AI Keynotes & Design Congresses',
      subtitle: 'Global gatherings of foundation model researchers, frontier software engineers, and luxury UX architects.',
      icon: <Briefcase size={22} style={{ color: 'var(--color-champagne)' }} />,
    },
  };

  const currentDomainMeta = domainDescriptions[activeDomain];

  return (
    <section
      id="multi-domain-directory"
      aria-labelledby="domain-section-title"
      className="reveal"
      style={{
        paddingTop: '48px',
        paddingBottom: '64px',
      }}
    >
      {/* Domain Header Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '20px',
          marginBottom: '28px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            {currentDomainMeta.icon}
            <span className="eyebrow" style={{ margin: 0, textTransform: 'uppercase' }}>
              K EXPLORE &middot; LIVE EXPERIENCES &middot; {activeDomain}
            </span>
          </div>
          <h2 id="domain-section-title" style={{ margin: '2px 0 8px 0', fontSize: '1.9rem' }}>
            {currentDomainMeta.title}
          </h2>
          <p style={{ maxWidth: '640px', color: 'var(--color-text-secondary)', fontSize: '0.94rem', margin: 0 }}>
            {currentDomainMeta.subtitle}
          </p>
        </div>

        {/* Sorting Dropdown */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ArrowUpDown size={14} style={{ color: 'var(--color-text-secondary)' }} />
          <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>Sort By:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CatalogSort)}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-surface)',
              color: 'var(--color-text)',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <option value="popular">Popularity &amp; Trending</option>
            <option value="date">Date (Earliest First)</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Subcategory Pills & Favorites Toggle */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          marginBottom: '32px',
        }}
      >
        {['All', ...categories.filter((category) => category !== 'All')].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              setSelectedCategory(cat);
              setShowFavoritesOnly(false);
            }}
            className={`btn btn-sm ${!showFavoritesOnly && selectedCategory === cat ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.8125rem', fontWeight: !showFavoritesOnly && selectedCategory === cat ? 600 : 500 }}
          >
            {cat}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
          className={`btn btn-sm ${showFavoritesOnly ? 'btn-champagne' : 'btn-secondary'}`}
          style={{ fontSize: '0.8125rem', fontWeight: showFavoritesOnly ? 700 : 500, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Heart size={13} fill={showFavoritesOnly ? '#EF4444' : 'none'} color={showFavoritesOnly ? '#EF4444' : 'currentColor'} />
          <span>Saved</span>
        </button>
      </div>

      {/* Events Grid */}
      {catalog.status === 'loading' ? (
        <p role="status">Loading events…</p>
      ) : catalog.status === 'error' ? (
        <div role="alert">
          <p>Events are unavailable right now.</p>
          <button className="btn btn-secondary btn-sm" onClick={catalog.retry}>Try again</button>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '64px 20px',
            backgroundColor: 'var(--color-surface)',
            borderRadius: '16px',
            border: '1px dashed var(--color-border)',
          }}
        >
          <Sparkles size={36} style={{ margin: '0 auto 12px auto', color: 'var(--color-champagne)' }} />
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem' }}>{showFavoritesOnly ? 'No saved events match your filters' : 'No events match your filters'}</h3>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem', marginBottom: '20px' }}>
            Try switching city to &ldquo;All Cities&rdquo; or clearing your search query.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
            }}
            className="btn btn-secondary btn-sm"
          >
            Reset Category
          </button>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
            gap: '24px',
          }}
        >
          {filteredEvents.map((event) => (
            <MultiDomainEventCard
              key={event.id}
              event={event}
              currency={currency}
              onSelectEvent={(ev) => setInspectingSlug(ev.slug)}
              onWatchVideo={(url, title) => setVideoModal({ url, title })}
              isBookmarked={favorites.includes(event.id)}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      )}

      {(page > 1 || catalog.data?.hasMore) && (
        <nav aria-label="Event pages" style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
          <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPagination({ key, page: page - 1 })}>Previous</button>
          <span>Page {page}</span>
          <button className="btn btn-secondary btn-sm" disabled={!catalog.data?.hasMore} onClick={() => setPagination({ key, page: page + 1 })}>Next</button>
        </nav>
      )}

      {inspectingSlug && detail.status === 'loading' && <p role="status">Loading event details…</p>}
      {inspectingSlug && detail.status === 'error' && (
        <div role="alert">
          <p>This event is unavailable.</p>
          <button className="btn btn-secondary btn-sm" onClick={closeDetails}>Dismiss</button>
        </div>
      )}
      {detail.data && (
        <EventDetailModal
          event={toDomainEvent(detail.data)}
          currency={currency}
          onClose={closeDetails}
          onReserve={detail.data.isBookable ? () => {
            const event = detail.data;
            closeDetails();
            if (signedIn) setReserveEvent(event);
            else onSignIn();
          } : undefined}
          showToast={showToast}
        />
      )}
      {reserveEvent && <ReservationDialog event={reserveEvent} onClose={() => setReserveEvent(null)} onOrder={catalog.retry} />}

      {/* Highlight Reel Video Lightbox Modal */}
      {videoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-modal-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            backgroundColor: 'var(--modal-overlay)',
            backdropFilter: 'blur(10px)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoModal(null);
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '800px',
              aspectRatio: '16/9',
              borderRadius: '12px',
              overflow: 'hidden',
              backgroundColor: '#000',
            }}
          >
            <button
              type="button"
              onClick={() => setVideoModal(null)}
              aria-label="Close video"
              className="btn btn-secondary"
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                width: '36px',
                height: '36px',
                padding: 0,
                borderRadius: '50%',
                background: 'rgba(0,0,0,0.7)',
                color: '#fff',
                border: 'none',
                zIndex: 10,
              }}
            >
              <X size={16} />
            </button>
            <iframe
              src={`${videoModal.url}?autoplay=1`}
              title={videoModal.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{ width: '100%', height: '100%', border: 'none' }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
