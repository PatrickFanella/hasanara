import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { api, createQueryClient } from '../services';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ExploreCollections from '../components/archive/ExploreCollections';
import { collectionHref, collections } from '../features/archive/exploreCollections';
import { playbackQueue } from '../services/playbackQueue';

function openCollection(slug?: string) {
  vi.spyOn(api, 'searchGrouped').mockResolvedValue({
    total_moments: 0,
    total_videos: 0,
    groups: [],
  });
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[collectionHref(slug)]}>
        <ExploreCollections />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

afterEach(() => vi.restoreAllMocks());

describe('Explore collections', () => {
  it('falls back to the collection directory for an unknown slug', () => {
    openCollection('unknown');
    expect(screen.getByText(/that collection is unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /kaya cam/i })).toHaveAttribute(
      'href',
      '/explore?view=collections&collection=kaya-cam'
    );
  });

  it('opens a collection from the directory and links to precise timestamps and related collections', () => {
    openCollection();
    fireEvent.click(screen.getByRole('link', { name: /kaya cam/i }));
    expect(screen.getByRole('heading', { name: 'Kaya cam' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /play a promise of puppy cam/i })).toHaveAttribute(
      'href',
      '/v/0437bedc-d6c9-4114-be3e-6a7282a4973c?t=5896&t_ms=5896930#moment-5896930'
    );
    expect(screen.getByRole('link', { name: 'Kaya puppy' })).toHaveAttribute(
      'href',
      '/search?q=Kaya+puppy'
    );
    fireEvent.click(screen.getByRole('link', { name: 'Out of the studio' }));
    expect(screen.getByRole('heading', { name: 'Out of the studio' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'All collections' }));
    expect(screen.getByRole('heading', { name: 'Browse collections' })).toBeInTheDocument();
  });

  it('adds moments in collection order and keeps previously queued citations', () => {
    const existing = {
      video_id: 'already-queued',
      video_title: 'Existing citation',
      start_ms: 11000,
      end_ms: 12000,
      snippet: 'Earlier pick',
      source: 'whisper',
      deep_link: '/v/already-queued?t=11',
    };
    const readQueue = vi.spyOn(playbackQueue, 'list').mockReturnValue([existing]);
    const saveQueue = vi.spyOn(playbackQueue, 'replace').mockImplementation((items) => items);
    try {
      openCollection('kaya-cam');
      const add = screen.getByRole('button', { name: 'Add all to playback queue' });
      fireEvent.click(add);
      const saved = saveQueue.mock.calls[0][0];
      expect(saved).toHaveLength(3);
      expect(saved[0]).toEqual(existing);
      expect(saved.slice(1).map(({ start_ms }) => start_ms)).toEqual(
        collections[0].moments.map(({ start_ms }) => start_ms)
      );
      expect(screen.getByRole('status')).toHaveTextContent('2 moments added');
      readQueue.mockReturnValue(saved);
      fireEvent.click(add);
      expect(saveQueue).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('status')).toHaveTextContent('already in the playback queue');
    } finally {
      readQueue.mockRestore();
      saveQueue.mockRestore();
    }
  });
});
