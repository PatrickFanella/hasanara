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
  expect((request.mock.calls[0][1]?.searchParams as URLSearchParams).get('include_related')).toBe(
    'false'
  );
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

it('loads related subjects separately when the main response omits them', async () => {
  let finishRelated!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    finishRelated = resolve;
  });
  const request = vi
    .spyOn(http, 'get')
    .mockImplementationOnce(
      (async () =>
        new Response(
          JSON.stringify({
            slug: 'new-york',
            label: 'New York',
            kind: 'topic',
            parent: null,
            children: [],
            related: [],
            roles: { subject: 1 },
            months: [],
            total: 1,
            items: [
              {
                video_id: 'vid',
                title: 'City discussion',
                start_ms: 0,
                broadcast_date: '2024-11-01',
                role: 'subject',
                snippet: null,
              },
            ],
          }),
          { status: 200 }
        )) as unknown as typeof http.get
    )
    .mockImplementationOnce((() => pending) as unknown as typeof http.get);
  open(<SubjectPanel name="New York" />);
  expect(await screen.findByRole('link', { name: /City discussion/ })).toBeVisible();
  expect(screen.queryByRole('link', { name: /History/ })).toBeNull();
  finishRelated(
    new Response(
      JSON.stringify([{ slug: 'history', label: 'History', kind: 'topic', recordings: 2 }])
    )
  );
  expect(await screen.findByRole('link', { name: /History/ })).toBeVisible();
  expect(request.mock.calls[1][0]).toBe('archive/entities/new-york/related');
});

it('keeps the subject usable and retries when related subjects fail', async () => {
  const request = vi
    .spyOn(http, 'get')
    .mockImplementationOnce(
      (async () =>
        new Response(
          JSON.stringify({
            slug: 'new-york',
            label: 'New York',
            kind: 'topic',
            parent: null,
            children: [],
            related: [],
            roles: { subject: 1 },
            months: [],
            total: 1,
            items: [],
          }),
          { status: 200 }
        )) as unknown as typeof http.get
    )
    .mockImplementationOnce(
      (async () => new Response('{}', { status: 503 })) as unknown as typeof http.get
    )
    .mockImplementationOnce(
      (async () =>
        new Response(
          JSON.stringify([{ slug: 'history', label: 'History', kind: 'topic', recordings: 2 }]),
          { status: 200 }
        )) as unknown as typeof http.get
    );
  open(<SubjectPanel name="New York" />);
  expect(await screen.findByText('1 matching recording')).toBeVisible();
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('link', { name: /History/ })).toBeVisible();
  expect(request.mock.calls).toHaveLength(3);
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

it('shows free provider capacity, safeguards, and recent failures when supported', async () => {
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
    free_inference: {
      enabled: true,
      active_route: 'glm-5.3',
      estimated_savings_usd: 12.34,
      reviews: [
        {
          video_id: 'video-id',
          title: 'Union debate',
          route: 'gpt-oss-120b',
          entities: [{ label: 'UN', kind: 'organization' }],
          aliases: [{ label: 'UN', canonical: 'United Nations' }],
          flagged_chapters: [1],
        },
      ],
      providers: [
        {
          route: 'glm-5.3',
          provider: 'OpenRouter',
          model: 'z-ai/glm-5.3:free',
          status: 'ready',
          reason: null,
          available_at: null,
          unit: 'requests',
          limit: 1000,
          used: 70,
          completed: 10,
          failed: 1,
          avg_seconds: 12.6,
        },
        {
          route: 'qwen3.8-27b',
          provider: 'Cloudflare Workers AI',
          model: '@cf/qwen/qwen3.8-27b',
          status: 'cooldown',
          reason: 'daily_quota',
          available_at: '2026-12-19T00:00:00Z',
          unit: 'neurons',
          limit: 10000,
          used: 10000,
          completed: 0,
          failed: 2,
          avg_seconds: null,
        },
      ],
      failures: [{ video_id: 'video-id', route: 'qwen3.8-27b', reason: 'daily quota' }],
    },
  });
  open(<AdminIntelligence />);
  expect(await screen.findByRole('heading', { name: 'Free inference' })).toBeVisible();
  expect(screen.getByText('Union debate')).toBeVisible();
  expect(screen.getByText(/Possible alias · UN → United Nations/)).toBeInTheDocument();
  expect(screen.getByText(/Check chapter evidence · 2/)).toBeInTheDocument();
  expect(screen.getByText(/Enabled.*last used · glm-5.3/)).toBeVisible();
  expect(screen.getByText(/Estimated paid inference avoided.*12.34/)).toBeVisible();
  expect(screen.getByRole('progressbar', { name: 'glm-5.3 daily capacity' })).toHaveAttribute(
    'aria-valuenow',
    '70'
  );
  expect(screen.getByText(/daily quota.*available/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Recording video-id' })).toHaveAttribute(
    'href',
    '/v/video-id'
  );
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
