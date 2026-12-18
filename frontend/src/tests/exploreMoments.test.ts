import { describe, expect, it } from 'vitest';
import { isPlayable, selectMoments } from '../features/archive/exploreMoments';
import type {
  ArchiveEvidenceMoment,
  ArchiveTopicCard,
  VideoChapter,
  VideoInfo,
} from '../types/api';

const sentence = 'The city council voted to expand bus service on weekends.';
const video = (id: string, broadcast_date = '2026-12-01'): VideoInfo => ({
  id,
  youtube_id: `youtube-${id}`,
  broadcast_date,
});

const evidence = (video: VideoInfo, start_ms = 0, snippet = sentence): ArchiveEvidenceMoment => ({
  video,
  start_ms,
  end_ms: start_ms + 3000,
  snippet,
});

const topic = (label: string, evidence: ArchiveEvidenceMoment[]): ArchiveTopicCard => ({
  slug: label.toLowerCase(),
  label,
  source: 'curated',
  aliases: [],
  total_moments: evidence.length,
  total_videos: evidence.length,
  recent_mentions_90d: 0,
  trend_score: 0,
  related_topics: [],
  evidence,
});

const chapter: VideoChapter = {
  chapter_index: 0,
  start_ms: 0,
  end_ms: 600_000,
  title: 'The vote to expand weekend bus service',
  summary: '',
  confidence_score: 0.95,
  status: 'published',
  source: 'manual',
  evidence: [
    { block_index: 1, start_ms: 5200, end_ms: 9800, text: sentence },
    { block_index: 2, start_ms: 185_000, end_ms: 190_000, text: 'A short fragment from later' },
  ],
};

describe('selectMoments', () => {
  it('uses the strongest chapter citation at its source timestamp', () => {
    const broadcast = video('a');
    const result = selectMoments(
      [evidence(broadcast)],
      [],
      [{ video: broadcast, chapters: [chapter] }],
      1
    );
    expect(result).toEqual([
      {
        video: broadcast,
        start_ms: 5200,
        end_ms: 9800,
        snippet: sentence,
        headline: chapter.title,
        chapter: true,
      },
    ]);
  });

  it('uses the excerpt when the chapter title is generic', () => {
    const result = selectMoments(
      [],
      [],
      [{ video: video('a'), chapters: [{ ...chapter, title: 'Transcript section 2' }] }],
      1
    );
    expect(result[0]).toMatchObject({ headline: sentence, start_ms: 5200 });
    expect(result[0]).not.toHaveProperty('chapter');
  });

  it('keeps transcript-generated chapters as plain excerpts and accepts short fallbacks', () => {
    const shortSnippet = 'Archive passage 350.';
    const result = selectMoments(
      [evidence({ ...video('short'), duration_seconds: 3661 }, 5_250_000, shortSnippet)],
      [],
      [
        {
          video: video('chapter'),
          chapters: [{ ...chapter, title: `Opening: ${sentence}`, source: 'transcript' }],
        },
      ]
    );
    expect(result[0]).toMatchObject({ headline: sentence, start_ms: 5200 });
    expect(result[0]).not.toHaveProperty('chapter');
    expect(result[1]).toMatchObject({ start_ms: 5_250_000, snippet: shortSnippet });
  });

  it('prefers full sentences to fragments and can use topic evidence', () => {
    const snippet = `and yeah so anyway. ${sentence}`;
    const result = selectMoments(
      [
        evidence(
          video('a'),
          0,
          'one long fragment about this that kind of continues on and never arrives at anything even after twenty long words'
        ),
      ],
      [topic('Transit', [evidence(video('b'), 0, snippet)])],
      [],
      1
    );
    expect(result[0]).toMatchObject({ headline: sentence, snippet, topic: 'Transit' });
  });

  it('rejects unplayable videos and invalid timestamps', () => {
    const off: VideoInfo = { ...video('off'), broadcast_kind: 'no_stream' };
    const missing = { ...video('missing'), youtube_id: '' };
    expect(isPlayable(off)).toBe(false);
    expect(
      isPlayable({ ...video('legacy'), title: 'HasanAbi December 6, 2026 – NO STREAM TODAY' })
    ).toBe(false);
    expect(isPlayable(missing)).toBe(false);
    expect(isPlayable({ ...video('extra'), broadcast_kind: 'extra' })).toBe(true);
    expect(
      selectMoments(
        [
          evidence(off),
          evidence(missing),
          evidence(video('negative'), -1),
          evidence(video('nan'), Number.NaN),
          { ...evidence(video('empty')), end_ms: 0 },
          evidence(video('blank'), 0, '>>   '),
        ],
        [],
        []
      )
    ).toEqual([]);
  });

  it('requires immigration context for ambiguous ICE topic evidence', () => {
    const wrong = evidence(
      video('wrong'),
      0,
      'We need more ice before bringing the drinks outside.'
    );
    const right = evidence(
      video('right'),
      0,
      'The immigration raid began shortly after the ICE agents arrived.'
    );
    expect(
      selectMoments([], [topic('ICE', [wrong, right])], []).map((moment) => moment.video.id)
    ).toEqual(['right']);
  });

  it('spreads moments across days and broadcasts before selecting more from the same stream', () => {
    const a = video('a', '2026-12-03');
    const b = video('b', '2026-12-03');
    const c = video('c', '2026-12-02');
    const pool = [evidence(a), evidence(a, 60_000), evidence(a, 300_000), evidence(b), evidence(c)];
    const result = selectMoments(pool, [], []);
    expect(result.map(({ video, start_ms }) => [video.id, start_ms])).toEqual([
      ['a', 0],
      ['c', 0],
      ['b', 0],
      ['a', 300_000],
    ]);
    expect(selectMoments([...pool].reverse(), [], [])).toEqual(result);
    expect(selectMoments(pool, [], [], 0)).toEqual([]);
  });
});
