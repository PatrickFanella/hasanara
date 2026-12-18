import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ExploreCompare from '../components/archive/ExploreCompare';
import { api } from '../services';
import type { EpisodeSearchGroup, GroupedSearchResponse } from '../types/api';

vi.mock('../services', () => ({ api: { searchGrouped: vi.fn() } }));

const search = vi.mocked(api.searchGrouped);
const moment = {
  id: 1,
  video_id: 'first',
  start_ms: 12_345,
  end_ms: 20_000,
  snippet: 'The <mark>election</mark> just ended.',
};
const group: EpisodeSearchGroup = {
  video: { id: 'first', youtube_id: 'youtube-first', title: 'Election recap' },
  moments: [moment],
};

function response(groups: EpisodeSearchGroup[] = []): GroupedSearchResponse {
  return { groups, total_moments: 0, total_videos: 0 };
}

function HistoryControls() {
  const navigate = useNavigate();
  const { search } = useLocation();
  return (
    <>
      <button onClick={() => void navigate(-1)}>Back</button>
      <button onClick={() => void navigate(1)}>Forward</button>
      <output aria-label="Query parameters">{search}</output>
    </>
  );
}

function open(url = '/explore?view=compare') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <ExploreCompare />
        <HistoryControls />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => search.mockReset());

describe('ExploreCompare', () => {
  it('shows playable transcript quotes and timestamp links in both date ranges', async () => {
    search.mockImplementation(async (_, filters) =>
      filters?.date_from?.startsWith('2020')
        ? response([
            {
              ...group,
              video: { ...group.video, broadcast_kind: 'no_stream' },
              moments: [{ ...moment, snippet: 'No stream text' }],
            },
            {
              ...group,
              moments: [{ ...moment, title_match: true, snippet: 'Title match text' }, moment],
            },
          ])
        : response([
            {
              video: { id: 'second', youtube_id: 'youtube-second', title: 'Next election' },
              moments: [
                {
                  ...moment,
                  video_id: 'second',
                  start_ms: 42_000,
                  end_ms: 45_000,
                  snippet: 'The next election.',
                },
              ],
            },
          ])
    );
    open();

    const then = within(screen.getByRole('region', { name: 'Then' }));
    const now = within(screen.getByRole('region', { name: 'Now' }));
    expect(await then.findByText('“The election just ended.”')).toBeInTheDocument();
    expect(await now.findByText('“The next election.”')).toBeInTheDocument();
    expect(then.getByRole('link', { name: /00:00:12 Election recap/ })).toHaveAttribute(
      'href',
      '/v/first?t=12&t_ms=12345#moment-12345'
    );
    expect(now.getByRole('link', { name: /00:00:42 Next election/ })).toHaveAttribute(
      'href',
      '/v/second?t=42#moment-42000'
    );
    expect(then.getByRole('link', { name: 'Search more from this period (Then)' })).toHaveAttribute(
      'href',
      '/search?q=electoral+college&date_from=2020-10-20&date_to=2020-11-17'
    );
    expect(then.queryByText(/No stream text|Title match text/)).toBeNull();
    expect(search).toHaveBeenCalledTimes(2);
    expect(search).toHaveBeenCalledWith(
      'electoral college',
      { date_from: '2020-10-20', date_to: '2020-11-17', limit: 50, match_mode: 'topic' },
      expect.any(AbortSignal)
    );
  });

  it('keeps loading, empty, and retry states independent', async () => {
    let resolveNow: (value: GroupedSearchResponse) => void = () => {};
    search
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveNow = resolve;
          })
      )
      .mockResolvedValueOnce(response([group]));
    open();

    const then = within(screen.getByRole('region', { name: 'Then' }));
    const now = within(screen.getByRole('region', { name: 'Now' }));
    expect(await then.findByRole('alert')).toHaveTextContent('This period could not be loaded.');
    expect(now.getByRole('status')).toHaveTextContent('Finding excerpts…');
    resolveNow(response());
    await now.findByText('No playable transcript excerpts in this sample.');
    fireEvent.click(then.getByRole('button', { name: 'Retry Then' }));
    expect(await then.findByText('“The election just ended.”')).toBeInTheDocument();
    expect(now.getByRole('status')).toHaveTextContent(
      'No playable transcript excerpts in this sample.'
    );
  });

  it('rejects invalid ranges and restores subjects and dates on history navigation', async () => {
    search.mockResolvedValue(response());
    open('/explore?view=compare&q=immigration&then_from=2021-01-01&then_to=2021-02-01');

    const from = () => within(screen.getByRole('group', { name: 'Then' })).getByLabelText('From');
    const subject = () => screen.getByRole('searchbox', { name: 'Subject' });
    await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    expect(subject()).toHaveValue('immigration');
    expect(from()).toHaveValue('2021-01-01');

    fireEvent.change(subject(), { target: { value: 'foreign policy' } });
    fireEvent.change(from(), { target: { value: '2021-03-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Check the dates for Then');
    expect(search).toHaveBeenCalledTimes(2);

    fireEvent.change(from(), { target: { value: '2021-01-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    await waitFor(() => expect(search).toHaveBeenCalledTimes(4));
    const params = screen.getByLabelText('Query parameters');
    expect(params).toHaveTextContent('q=foreign+policy&then_from=2021-01-15');

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(subject()).toHaveValue('immigration');
    expect(from()).toHaveValue('2021-01-01');

    fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
    expect(subject()).toHaveValue('foreign policy');
    expect(from()).toHaveValue('2021-01-15');
  });

  it('suppresses an invalid linked range without blocking the valid period', async () => {
    search.mockResolvedValue(response());
    open('/explore?view=compare&q=election&then_from=2020-02-30');

    expect(
      await screen.findByText('No playable transcript excerpts in this sample.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Enter a valid range with the start date on or before the end date.')
    ).toBeInTheDocument();
    expect(search).toHaveBeenCalledOnce();
    expect(search.mock.calls[0][1]?.date_from).toBe('2024-10-22');
  });
});
