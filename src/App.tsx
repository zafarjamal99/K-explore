import React, { useState, useEffect, useMemo } from 'react';
import Navbar from './components/Navbar';
import DomainBar from './components/DomainBar';
import MultiDomainDirectory from './components/MultiDomainDirectory';
import UserAccountDrawer from './components/UserAccountDrawer';
import Hero from './components/Hero';
import ArtistBio from './components/ArtistBio';
import Discography from './components/Discography';
import TourCalendar from './components/TourCalendar';
import LiveVideoPlayer from './components/LiveVideoPlayer';
import MediaGallery from './components/MediaGallery';
import BlogSection from './components/BlogSection';
import BookingForm from './components/BookingForm';
import ContactForm from './components/ContactForm';
import Footer from './components/Footer';
import TicketRsvpModal from './components/TicketRsvpModal';
import AccountDialog from './components/AccountDialog';
import type { AccountProfile } from './components/AccountDialog';
import OrganizerConsole from './components/OrganizerConsole';
import Toast from './components/Toast';
import ScrollProgressBar from './components/ScrollProgressBar';

import { ARTIST_PROFILE } from './data/artistData';
import { TourDate, EventDomain, CurrencyCode } from './types';
import type { CatalogFilters, CatalogPage } from '../shared/catalogue';
import { useApiData } from './hooks/useApiData';
import { toDomainEvent } from './services/catalogue';
import { useTheme } from './hooks/useTheme';
import { useScrollReveal } from './hooks/useScrollReveal';
import { useDebounce } from './hooks/useDebounce';
import { useFavorites } from './hooks/useFavorites';
import {
  getCustomTourDates,
  getStoredCurrency,
  saveStoredCurrency,
} from './utils/storageUtils';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { favorites, toggleFavorite, count: favoritesCount } = useFavorites();

  // Multi-Domain Navigation State
  const [activeDomain, setActiveDomain] = useState<EventDomain>('concerts');
  const [selectedCity, setSelectedCity] = useState<string>('All Cities');
  const [currency, setCurrency] = useState<CurrencyCode>(() => getStoredCurrency());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebounce(searchQuery, 250);
  const [isMyBookingsOpen, setIsMyBookingsOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'bookings' | 'saved'>('bookings');

  // Dialog & Modal states
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [accountOverride, setAccount] = useState<AccountProfile | null>();
  const session = useApiData<AccountProfile>('/auth/me');
  const account = accountOverride === undefined ? session.data ?? null : accountOverride;
  const [ticketRsvpTour, setTicketRsvpTour] = useState<TourDate | null>(null);

  // Inquiries and custom tours count for badges
  const [customTours] = useState<TourDate[]>(() => getCustomTourDates());
  const filters = useApiData<CatalogFilters>(`/events/filters?domain=${activeDomain}`);
  const saved = useApiData<CatalogPage>(favorites.length && isMyBookingsOpen
    ? '/events?' + new URLSearchParams({ ids: favorites.slice(0, 50).join(','), limit: '50' })
    : null);

  // Global Toast notification system
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
    id: number;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type, id: Date.now() });
  };

  const handleCurrencyChange = (newCurrency: CurrencyCode) => {
    setCurrency(newCurrency);
    saveStoredCurrency(newCurrency);
    showToast(`Currency switched to ${newCurrency}.`, 'info');
  };

  const openOrganizerConsole = () => {
    if (!account) {
      setIsAccountOpen(true);
      return;
    }
    if (account.role === 'ORGANIZER' || account.role === 'ADMIN' || account.role === 'SUPER_ADMIN') {
      setIsAdminOpen(true);
    } else {
      showToast('Organizer access requires an authorized account.', 'info');
    }
  };

  // Combine static artist tour dates with user-created custom dates from CMS
  const allTourDates = useMemo(() => {
    return [...customTours, ...ARTIST_PROFILE.tours];
  }, [customTours]);

  // Activate luxury editorial scroll reveal
  useScrollReveal([allTourDates.length, activeDomain]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Structured Data Schema (Schema.org MusicGroup & Event)
  useEffect(() => {
    const schemaData = {
      '@context': 'https://schema.org',
      '@type': 'MusicGroup',
      name: ARTIST_PROFILE.name,
      genre: ARTIST_PROFILE.genre,
      url: window.location.origin,
      image: ARTIST_PROFILE.portraitImageUrl,
      description: ARTIST_PROFILE.tagline,
      sameAs: [
        ARTIST_PROFILE.spotifyUrl,
        ARTIST_PROFILE.appleMusicUrl,
        ARTIST_PROFILE.youtubeUrl,
        ARTIST_PROFILE.instagramUrl,
      ],
      album: ARTIST_PROFILE.albums.map((album) => ({
        '@type': 'MusicAlbum',
        name: album.title,
        datePublished: album.releaseDate,
        image: album.coverImage,
      })),
      event: allTourDates.slice(0, 5).map((tour) => ({
        '@type': 'MusicEvent',
        name: `${ARTIST_PROFILE.name} - ${tour.venue}`,
        startDate: tour.eventDate,
        location: {
          '@type': 'Place',
          name: tour.venue,
          address: {
            '@type': 'PostalAddress',
            addressLocality: tour.city,
            addressCountry: tour.country,
          },
        },
      })),
    };

    let scriptTag = document.getElementById('musicgroup-schema') as HTMLScriptElement | null;
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = 'musicgroup-schema';
      scriptTag.type = 'application/ld+json';
      document.head.appendChild(scriptTag);
    }
    scriptTag.text = JSON.stringify(schemaData);
  }, [allTourDates]);

  return (
    <div className="app-shell" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Reading & Scroll Progress Indicator */}
      <ScrollProgressBar />

      {/* Top Main Navbar */}
      <Navbar
        theme={theme}
        toggleTheme={toggleTheme}
        onOpenAdmin={openOrganizerConsole}
      />

      {/* Main Content Layout */}
      <main id="main-content" className="container" style={{ flex: 1, paddingBottom: '32px' }}>
        {/* 1. Hero Section */}
        <Hero
          artist={ARTIST_PROFILE}
          onExploreTour={() => scrollToSection('tour-dates')}
          onListenMusic={() => scrollToSection('discography')}
        />

        {/* 2. Artist Story & Biography: "Where classical rigor dissolves into modular transcendence." */}
        <ArtistBio artist={ARTIST_PROFILE} />

        {/* 3. RIGHT AFTER "Where classical rigor dissolves into modular transcendence." block: */}
        {/* Domain Options (Concerts, Sports, Theater, Conferences) & Universal Search */}
        <DomainBar
          activeDomain={activeDomain}
          onSelectDomain={(d) => {
            setActiveDomain(d);
          }}
          selectedCity={selectedCity}
          cities={filters.data?.cities ?? []}
          onSelectCity={(c) => setSelectedCity(c)}
          currency={currency}
          onSelectCurrency={handleCurrencyChange}
          searchQuery={searchQuery}
          onSearchChange={(q) => setSearchQuery(q)}
          onOpenAccount={() => setIsAccountOpen(true)}
          signedIn={Boolean(account)}
          onOpenMyBookings={() => {
            setDrawerTab('bookings');
            setIsMyBookingsOpen(true);
          }}
          savedCount={favoritesCount}
          onOpenSaved={() => {
            setDrawerTab('saved');
            setIsMyBookingsOpen(true);
          }}
        />

        {/* 4. Multi-Domain Event Directory Grid */}
        <MultiDomainDirectory
          key={activeDomain}
          categories={filters.data?.categories ?? []}
          activeDomain={activeDomain}
          selectedCity={selectedCity}
          currency={currency}
          searchQuery={debouncedSearchQuery}
          showToast={showToast}
          favorites={favorites}
          signedIn={Boolean(account)}
          onSignIn={() => setIsAccountOpen(true)}
          onToggleBookmark={(ev) => {
            const isNowSaved = toggleFavorite(ev.id);
            showToast(
              isNowSaved ? `Added "${ev.title}" to saved favorites.` : `Removed from favorites.`,
              'info'
            );
          }}
        />

        {/* 5. Deep-Dive Recorded Works & Tour Schedule */}
        <Discography albums={ARTIST_PROFILE.albums} />

        {/* Tour Calendar & RSVP Pass */}
        <TourCalendar
          dates={allTourDates}
          artistName={ARTIST_PROFILE.name}
          onSelectTicketRsvp={(tour) => setTicketRsvpTour(tour)}
          showToast={showToast}
        />

        {/* Live Broadcast Player & Real-Time Chat */}
        <LiveVideoPlayer />

        {/* High-Resolution Media Gallery */}
        <MediaGallery media={ARTIST_PROFILE.media} />

        {/* News & Editorial Dispatches */}
        <BlogSection posts={ARTIST_PROFILE.posts} showToast={showToast} />

        {/* Promoter Tour Booking Inquiry Portal */}
        <BookingForm
          artistName={ARTIST_PROFILE.name}
          showToast={showToast}
        />

        {/* General, Press & Licensing Contact */}
        <ContactForm showToast={showToast} />
      </main>

      {/* Global Luxury Footer */}
      <Footer
        artist={ARTIST_PROFILE}
        onOpenAdmin={openOrganizerConsole}
      />

      {/* Ticket RSVP Pass Modal */}
      {ticketRsvpTour && (
        <TicketRsvpModal
          tour={ticketRsvpTour}
          artistName={ARTIST_PROFILE.name}
          onClose={() => setTicketRsvpTour(null)}
          showToast={showToast}
        />
      )}

      {/* Tour Manager CMS Dashboard */}
      {isAdminOpen && account && <OrganizerConsole account={account} onClose={() => setIsAdminOpen(false)} />}
      {isAccountOpen && <AccountDialog account={account} onAccountChange={setAccount} onClose={() => setIsAccountOpen(false)} />}

      {/* My Tickets & Saved Favorites Drawer */}
      {isMyBookingsOpen && <UserAccountDrawer
        isOpen={isMyBookingsOpen}
        onClose={() => setIsMyBookingsOpen(false)}
        signedIn={Boolean(account)}
        onSignIn={() => {
          setIsMyBookingsOpen(false);
          setIsAccountOpen(true);
        }}
        currency={currency}
        onExploreEvents={() => scrollToSection('multi-domain-directory')}
        savedEvents={saved.data?.items.map(toDomainEvent) ?? []}
        savedStatus={saved.status}
        onRemoveFavorite={(id) => {
          toggleFavorite(id);
          showToast('Removed from favorites.', 'info');
        }}
        onSelectEvent={(ev) => {
          setActiveDomain(ev.domain);
          scrollToSection('multi-domain-directory');
        }}
        initialTab={drawerTab}
      />}

      {/* Toast Feedbacks */}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
