import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import axe from 'axe-core';
import ExplorePage from '../routes/ExplorePage';
import { api, createQueryClient } from '../services';
import type { ArchivePeriodOption, ExploreIntelligenceResponse } from '../types/api';

const month = {
  slug: '2026-05',
  label: 'May 2026',
  kind: 'month',
  date_from: '2026-05-01',
  date_to: '2026-05-31',
  video_count: 2,
  total_duration_seconds: 3600,
};
const election = {
  ...month,
  slug: '2024-election',
  label: 'Election 2024',
  kind: 'event',
  date_from: '2024-01-01',
  date_to: '2024-11-06',
};
const video = {
  id: 'clip',
  youtube_id: 'sample',
  title: 'A discussion of housing',
  broadcast_date: '2026-05-14',
};
const evidence = {
  video,
  start_ms: 6543,
  end_ms: 9876,
  snippet: 'What changed in the latest housing bill?',
};
const topic = {
  label: 'Housing',
  slug: 'housing',
  source: 'curated',
  aliases: [],
  recent_mentions_90d: 234,
  total_moments: 234,
  total_videos: 4,
  trend_score: 5,
  related_topics: [],
  evidence: [evidence],
};
function response(period: ArchivePeriodOption = month): ExploreIntelligenceResponse {
  const cited = { ...evidence, video: { ...video, broadcast_date: period.date_to } };
  return {
    summary: {
      creator_name: 'HasanAra',
      recent_videos: [],
      popular_searches: [],
      video_count: 2,
      total_duration_seconds: 3600,
      transcript_word_count: 500,
    },
    trending_searches: [],
    suggested_searches: [],
    exploration_modes: [],
    selected_period: period,
    period_options: [month, election],
    periods: [
      {
        period: period.slug,
        label: period.label,
        video_count: 2,
        total_duration_seconds: 3600,
        videos: [cited.video],
        top_topics: [{ ...topic, evidence: [cited] }],
        evidence: [cited],
        summary: 'Evidence: arbitrary | fragments',
      },
    ],
    topic_cards: [],
    people: [{ slug: 'guest', display_name: 'Guest One', aliases: [], role: 'guest' }],
    tags: [{ slug: 'gaming', label: 'Gaming', kind: 'category' }],
  };
}
function open(path = '/explore') {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <ExplorePage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}
beforeEach(() => {
  vi.spyOn(api, 'getExploreIntelligence').mockImplementation(async (opts) =>
    response(opts?.period === election.slug ? election : month)
  );
  vi.spyOn(api, 'getExplorePeriods').mockImplementation(async (opts) => ({
    periods: [month, election].filter((p) => p.kind === opts?.kind),
  }));
  vi.spyOn(api, 'getVideoChapters').mockResolvedValue({
    video_id: video.id,
    chapters: [],
    source: 'transcript',
  });
  vi.spyOn(api, 'listStreamLibrary').mockResolvedValue({
    items: [
      video,
      { ...video, id: 'absent', broadcast_kind: 'no_stream', title: 'NO STREAM TODAY' },
    ],
    page_info: { has_next_page: false, has_previous_page: false },
  });
  vi.spyOn(api, 'listDiscovery').mockResolvedValue({
    items: [{ kind: 'topic', topic: { ...topic, slug: 'history', label: 'History' } }],
    page_info: { has_next_page: false, has_previous_page: false },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('leads with a timestamp, hides invalid metrics and links to real event collections', async () => {
  const { container } = open();
  const link = await screen.findByRole('link', { name: /Open cited moment/ });
  expect(link).toHaveAttribute('href', '/v/clip?t=6&t_ms=6543#moment-6543');
  expect(screen.getByRole('link', { name: /Election 2024/ })).toHaveAttribute(
    'href',
    '/explore?kind=event&period=2024-election'
  );
  expect(screen.queryByText(/arbitrary|90d|234|NO STREAM TODAY/i)).toBeNull();
  expect(await screen.findByRole('link', { name: /Browse all VODs/ })).toHaveAttribute(
    'href',
    '/episodes?date_from=2026-05-01&date_to=2026-05-31'
  );
  expect((await axe.run(container)).violations).toEqual([]);
}, 15000);

it('uses chapter evidence and changes the featured citation when surprised', async () => {
  vi.mocked(api.getVideoChapters).mockResolvedValue({
    video_id: 'clip',
    source: 'persisted',
    chapters: [
      {
        chapter_index: 0,
        title: 'A vote on public housing',
        start_ms: 150000,
        end_ms: 200000,
        source: 'manual',
        summary: '',
        confidence_score: 1,
        status: 'published',
        evidence: [
          {
            block_index: 4,
            start_ms: 160100,
            end_ms: 172000,
            text: 'The council voted to fund housing for thousands of people.',
          },
        ],
      },
    ],
  });
  open();
  expect(await screen.findByRole('heading', { name: 'A vote on public housing' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
  expect(screen.getByRole('blockquote')).toHaveTextContent(evidence.snippet);
});

it('keeps topics, people and tags inside the selected event and supports direct visits', async () => {
  open('/explore?kind=event&period=2024-election');
  for (const [name, q] of [
    ['Housing', 'Housing'],
    ['Guest One', 'Guest+One'],
    ['#Gaming', 'Gaming'],
  ]) {
    expect(await screen.findByRole('link', { name: new RegExp(name) })).toHaveAttribute(
      'href',
      `/search?q=${q}&date_from=2024-01-01&date_to=2024-11-06`
    );
  }
  expect(api.getExploreIntelligence).toHaveBeenCalledWith({
    period: '2024-election',
    topic_limit: 20,
  });
  fireEvent.click(screen.getByRole('link', { name: 'Discover' }));
  expect(await screen.findByRole('heading', { name: 'May 2026' })).toBeVisible();
});

it('filters the archive directory and provides a full search escape hatch', async () => {
  open('/explore?view=topics');
  expect(await screen.findByRole('link', { name: 'History' })).toHaveAttribute(
    'href',
    '/topics/History'
  );
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Guest' } });
  expect(screen.queryByText('History')).toBeNull();
  expect(screen.getByRole('link', { name: /Guest One/ })).toHaveAttribute(
    'href',
    '/topics/Guest%20One'
  );
  expect(screen.getByRole('link', { name: /Search transcripts/ })).toHaveAttribute(
    'href',
    '/search?q=Guest'
  );
});

it('uses the exact custom range even when a bookmarked URL also includes a stale slug', async () => {
  open('/explore?period=2024-election&date_from=2026-05-11&date_to=2026-05-15&granularity=week');
  expect(await screen.findByRole('heading', { name: 'Week of May 11, 2026' })).toBeVisible();
  expect(api.getExploreIntelligence).not.toHaveBeenCalled();
  expect(api.listStreamLibrary).toHaveBeenCalledWith(
    expect.objectContaining({
      date_from: '2026-05-11',
      date_to: '2026-05-15',
      date_field: 'broadcast_date',
    }),
    expect.any(AbortSignal)
  );
});

it('offers a retry and never presents unrelated coverage for an unknown period', async () => {
  vi.mocked(api.getExploreIntelligence).mockRejectedValueOnce(new Error('offline'));
  open('/explore?period=missing');
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('period is unavailable'));
  expect(screen.queryByRole('link', { name: /Open cited moment/ })).toBeNull();
});

it('keeps source links usable when chapter enrichment is unavailable', async () => {
  vi.mocked(api.getVideoChapters).mockRejectedValue(new Error('offline'));
  open();
  expect(await screen.findByRole('link', { name: /Open cited moment/ })).toBeVisible();
  expect(await screen.findByRole('link', { name: /Browse all VODs/ })).toBeVisible();
});

it('links recurring holidays to real broadcast years instead of the placeholder year', async () => {
  const annual = response({
    ...month,
    kind: 'holiday',
    slug: 'may-day',
    label: 'May Day',
    recurring_month: 5,
    recurring_day: 1,
    date_from: '1970-05-01',
    date_to: '1970-05-01',
  });
  annual.periods[0].videos = [{ ...video, broadcast_date: '2025-05-01' }];
  annual.periods[0].evidence = [];
  vi.mocked(api.getExploreIntelligence).mockResolvedValue(annual);
  open('/explore?kind=holiday&period=may-day');
  expect(await screen.findByRole('link', { name: 'May 1, 2025' })).toHaveAttribute(
    'href',
    '/episodes?date_from=2025-05-01&date_to=2025-05-01'
  );
  expect(api.listStreamLibrary).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Housing' })).toHaveAttribute('href', '/topics/Housing');
});

it('links to past broadcasts on this calendar day and excludes no-stream entries', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 4, 14, 12));
  const today = new Date();
  const date = new Date(Date.UTC(today.getFullYear() - 1, today.getMonth(), today.getDate()))
    .toISOString()
    .slice(0, 10);
  vi.mocked(api.listStreamLibrary).mockImplementation(async (opts) => ({
    items:
      opts?.date_from === date
        ? [{ ...video, broadcast_date: date, id: 'history', title: 'Interview from last year' }]
        : [],
    page_info: { has_next_page: false, has_previous_page: false },
  }));
  open();
  expect(await screen.findByRole('link', { name: /Interview from last year/ })).toHaveAttribute(
    'href',
    '/v/history'
  );
});
