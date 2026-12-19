import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../services/api', () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

import { http } from '../services/api';
import { parseStartTime } from '../features/admin/startTime';
import AdminDictionary from '../routes/admin/AdminDictionary';
import AdminStreamStarts from '../routes/admin/AdminStreamStarts';

const json = (value: unknown) => ({ json: () => Promise.resolve(value) }) as never;

const entry = {
  id: 'entry-1',
  term: 'Abdul El-Sayed',
  heard: ['Abdul Elsa Ed'],
  case_sensitive: false,
  note: null,
  active: true,
  updated_at: '2026-12-19T00:00:00Z',
};

describe('parseStartTime', () => {
  it.each([
    ['8:29', 509_000],
    ['00:08:29', 509_000],
    ['1:02:03', 3_723_000],
    ['509', 509_000],
    ['8:70', null],
    ['1:70:00', null],
    ['soon', null],
    ['', null],
  ])('reads %s', (value, expected) => expect(parseStartTime(value)).toBe(expected));
});

describe('AdminStreamStarts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(http.get).mockReturnValue(
      json({
        items: [
          {
            video_id: 'video-1',
            youtube_id: 'yt-1',
            title: 'December stream',
            broadcast_date: '2026-12-17',
            duration_seconds: 20_000,
            status: 'review',
            content_start_ms: null,
            suggested_ms: 509_199,
            opening: "What's going on everybody",
          },
        ],
        total: 1,
        counts: { review: 1, auto: 1900 },
      })
    );
    vi.mocked(http.put).mockReturnValue(json({}));
  });

  it('offers the suggested start and saves a corrected one', async () => {
    const user = userEvent.setup();
    render(<AdminStreamStarts />, { wrapper: MemoryRouter });
    const input = await screen.findByLabelText('Start time for December stream');
    expect(input).toHaveValue('00:08:29');
    expect(screen.getByRole('link', { name: '00:08:29' })).toHaveAttribute(
      'href',
      '/v/video-1?t=509'
    );
    await user.clear(input);
    await user.type(input, 'nine');
    await user.click(screen.getByRole('button', { name: 'Use this start' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a time');
    expect(http.put).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, '9:41');
    await user.click(screen.getByRole('button', { name: 'Use this start' }));
    expect(http.put).toHaveBeenCalledWith('admin/transcripts/stream-starts/video-1', {
      json: { start_ms: 581_000 },
    });
    expect(await screen.findByText('Start set to 00:09:41: December stream')).toBeInTheDocument();
  });

  it('records that a stream has no pre-show', async () => {
    const user = userEvent.setup();
    render(<AdminStreamStarts />, { wrapper: MemoryRouter });
    await user.click(await screen.findByRole('button', { name: 'No pre-show' }));
    expect(http.put).toHaveBeenCalledWith(expect.any(String), { json: { start_ms: 0 } });
  });
});

describe('AdminDictionary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(http.get).mockReturnValue(json({ items: [entry], corrected_segments: 12 }));
  });

  it('previews an entry, saves it and corrects every batch', async () => {
    const user = userEvent.setup();
    const applied = [
      { changed: 5, remaining: 3 },
      { changed: 3, remaining: 0 },
    ];
    vi.mocked(http.post).mockImplementation(((path: string) =>
      path.endsWith('/preview')
        ? json({
            segments: 8,
            recordings: 2,
            samples: [
              { video_id: 'v', start_ms: 1000, before: 'a Sompiker', after: 'Hasan Piker' },
            ],
          })
        : path.endsWith('/apply')
          ? json(applied.shift())
          : json(entry)) as never);
    render(<AdminDictionary />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Corrects: Abdul Elsa Ed')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Correct spelling'), 'Hasan Piker');
    await user.type(
      screen.getByLabelText('Wrong versions, one per line'),
      'a Sompiker{enter} son piker '
    );
    await user.click(screen.getByRole('button', { name: 'Preview changes' }));
    const preview = await screen.findByRole('region', { name: 'Preview' });
    expect(preview).toHaveTextContent('8 lines in 2 recordings would change.');
    expect(within(preview).getByText('a Sompiker')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save and correct' }));
    expect(
      await screen.findByText('“Hasan Piker” saved. 8 transcript lines updated.')
    ).toBeInTheDocument();
    expect(http.post).toHaveBeenCalledWith('admin/transcripts/dictionary', {
      json: {
        term: 'Hasan Piker',
        heard: ['a Sompiker', 'son piker'],
        case_sensitive: false,
        note: null,
        active: true,
      },
    });
    expect(applied).toHaveLength(0);
  });

  it('deletes an entry and puts the original text back', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('confirm', () => true);
    vi.mocked(http.delete).mockReturnValue(Promise.resolve() as never);
    vi.mocked(http.post).mockReturnValue(json({ changed: 12, remaining: 0 }));
    render(<AdminDictionary />, { wrapper: MemoryRouter });
    await user.click(await screen.findByRole('button', { name: 'Delete Abdul El-Sayed' }));
    await waitFor(() =>
      expect(http.delete).toHaveBeenCalledWith('admin/transcripts/dictionary/entry-1')
    );
    expect(await screen.findByText(/12 transcript lines put back/)).toBeInTheDocument();
  });
});
