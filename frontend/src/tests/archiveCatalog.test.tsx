import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api, createQueryClient, http } from '../services';
import SubjectPanel from '../components/archive/SubjectPanel';
import CollectionMatches from '../components/archive/CollectionMatches';
import { collections } from '../features/archive/exploreCollections';
import AdminIntelligence from '../routes/admin/AdminIntelligence';
import type { ReactElement } from 'react';

function open(element: ReactElement) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>
  );
}
function respond(data: unknown, status = 200) {
  return vi
    .spyOn(http, 'get')
    .mockImplementation(
      (async () => new Response(JSON.stringify(data), { status })) as unknown as typeof http.get
    );
}
afterEach(() => vi.restoreAllMocks());

it('drills down from monthly coverage to confirmed appearances and timecoded evidence', async () => {
  const request = respond({
    slug: 'guest',
    label: 'Guest',
    kind: 'person',
    parent: null,
    children: [],
    related: [{ slug: 'history', label: 'History', kind: 'topic', recordings: 2 }],
    roles: { appearance: 1, mention: 3 },
    months: [{ month: '2024-11', recordings: 20, matched: 4 }],
    total: 7,
    items: [
      {
        video_id: 'vid',
        title: 'Interview',
        start_ms: 12500,
        broadcast_date: '2024-11-01',
        role: 'appearance',
        snippet: 'Joined on stream',
      },
    ],
  });
  open(<SubjectPanel name="Guest" trend />);
  expect(await screen.findByText('20%')).toBeVisible();
  expect(request.mock.calls[0][1]?.timeout).toBe(30_000);
  expect(screen.getByRole('link', { name: /Interview/ })).toHaveAttribute(
    'href',
    '/v/vid?t=12&t_ms=12500#moment-12500'
  );
  expect(screen.getByRole('link', { name: /History/ })).toHaveAttribute(
    'href',
    '/topics/History?entity=history'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('7–7 of 7');
  expect(request.mock.calls.at(-1)?.[1]?.timeout).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: /Appearances/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Nov 2024, 4 of 20 broadcasts' }));
  await screen.findByText('4 of 20 broadcasts in 2024-11');
  const params = request.mock.calls.at(-1)?.[1]?.searchParams as URLSearchParams;
  expect(params.get('role')).toBe('appearance');
  expect(params.get('month')).toBe('2024-11');
  expect(request.mock.calls.at(-1)?.[1]?.timeout).toBeUndefined();
});

it('distinguishes missing subjects from transport failures', async () => {
  respond({}, 404);
  open(<SubjectPanel name="unpublished" trend />);
  expect(await screen.findByText(/No published subject/)).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('shows operator budgets and queue state without a resume action', async () => {
  respond({
    status: 'paused',
    reason: 'credit_exhausted',
    jobs: { parked: 3 },
    usage: {
      attempts_24h: 3,
      recorded_cost_usd_24h: 0.3,
      reserved_cost_usd_24h: 0.1,
      recent_finished: 3,
      recent_failures: 1,
    },
    daily_limit: 5,
    attempt_limit: 20,
    recordings: 80,
    chaptered: 32,
    review: 10,
  });
  open(<AdminIntelligence />);
  expect(await screen.findByText(/Provider credits exhausted/)).toBeVisible();
  expect(screen.getByText(/0.300 recorded/)).toBeVisible();
  expect(screen.getByText(/32 of 80/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /resume/i })).toBeNull();
});

it('includes a matching recording once and skips pinned and excluded videos', async () => {
  const collection = collections[0];
  const groups = [collection.moments[0].video_id, 'excluded', 'new'].map((id) => ({
    video: { id, youtube_id: 'example', title: id, broadcast_date: '2024-01-03' },
    moments: [{ id: 1, video_id: id, start_ms: 50, end_ms: 500, snippet: 'Kaya puppy ' + id }],
  }));
  const search = vi
    .spyOn(api, 'searchGrouped')
    .mockResolvedValue({ groups, total_moments: 3, total_videos: 3 });
  open(<CollectionMatches collection={{ ...collection, excludeVideos: ['excluded'] }} />);
  await waitFor(() => expect(search).toHaveBeenCalledTimes(collection.queries.length));
  expect(await screen.findByText('Kaya puppy new')).toBeVisible();
  expect(screen.getAllByRole('link')).toHaveLength(1);
});
