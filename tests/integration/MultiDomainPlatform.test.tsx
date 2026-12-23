import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../../src/App';
import { installApiMock } from '../apiMock';

// Mock canvas-confetti
vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

describe('K Explore Multi-Domain Platform Integration Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    installApiMock();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the domain ribbon with Concerts, Sports, Theater, and Conferences', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: /Concerts & Live Music/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sports & Stadiums/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Theater & Musicals/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Conferences & Summits/i })).toBeInTheDocument();
  });

  it('switches between domains and displays domain-specific events', async () => {
    render(<App />);

    // 1. Switch to Sports Domain
    const sportsBtn = screen.getByRole('button', { name: /Sports & Stadiums/i });
    fireEvent.click(sportsBtn);

    await waitFor(() => {
      expect(screen.getByText(/Stadium Sports, Derbies & Motorsports/i)).toBeInTheDocument();
      expect(screen.getByText(/National Super League Derby/i)).toBeInTheDocument();
    });

    // 2. Switch to Theater Domain
    const theaterBtn = screen.getByRole('button', { name: /Theater & Musicals/i });
    fireEvent.click(theaterBtn);

    await waitFor(() => {
      expect(screen.getByText(/Broadway Revivals, Musicals & Classical Theater/i)).toBeInTheDocument();
      expect(screen.getByText(/The Phantom of the Opera/i)).toBeInTheDocument();
    });

    // 3. Switch to Conferences Domain
    const confBtn = screen.getByRole('button', { name: /Conferences & Summits/i });
    fireEvent.click(confBtn);

    await waitFor(() => {
      expect(screen.getByText(/Tech Summits, AI Keynotes & Design Congresses/i)).toBeInTheDocument();
      expect(screen.getByText(/Global AI & Autonomous Agents World Summit 2026/i)).toBeInTheDocument();
    });
  });

  it('filters events by city and search query', async () => {
    render(<App />);

    // Switch to Sports
    fireEvent.click(screen.getByRole('button', { name: /Sports & Stadiums/i }));

    const searchInput = screen.getByPlaceholderText(/Search concerts, stadiums, plays/i);
    fireEvent.change(searchInput, { target: { value: 'Cricket' } });

    await waitFor(() => {
      expect(screen.getByText(/International T20 Super Series: India vs Australia/i)).toBeInTheDocument();
      expect(screen.queryByText(/National Super League Derby/i)).not.toBeInTheDocument();
    });
  });

  it('loads bookable event details and asks the customer to sign in before reserving', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Conferences & Summits/i }));
    const card = (await screen.findByText(/Global AI & Autonomous Agents World Summit 2026/i)).closest('article');
    fireEvent.click(within(card!).getByRole('button', { name: /Event details/i }));
    const details = await screen.findByRole('dialog');
    fireEvent.click(within(details).getByRole('button', { name: /Reserve tickets/i }));
    expect(await screen.findByRole('dialog', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a failure state when the event API returns frontend HTML', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!DOCTYPE html>', { headers: { 'content-type': 'text/html' } })));
    render(<App />);
    expect(await screen.findByText(/Events are unavailable right now/i)).toBeInTheDocument();
    expect(screen.queryByText(/National Super League Derby/i)).not.toBeInTheDocument();
  });

  it('opens My Tickets drawer and displays saved bookings', async () => {
    render(<App />);

    // Click "My Tickets"
    const myTicketsBtn = screen.getByRole('button', { name: /My Tickets/i });
    fireEvent.click(myTicketsBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/My Tickets & Bookings/i)).toBeInTheDocument();
    });
  });

  it('bookmarks an event and filters saved favorites', async () => {
    render(<App />);

    // Click bookmark heart button on the first card
    const bookmarkButtons = await screen.findAllByRole('button', { name: /Save .* to favorites/i });
    expect(bookmarkButtons.length).toBeGreaterThan(0);
    fireEvent.click(bookmarkButtons[0]);

    // Open Saved drawer from domain bar
    const savedBtn = screen.getByTitle('View saved and bookmarked events');
    fireEvent.click(savedBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/Saved Favorites/i)).toBeInTheDocument();
    });
  });
});
