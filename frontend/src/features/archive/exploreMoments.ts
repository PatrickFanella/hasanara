import type {
  ArchiveEvidenceMoment,
  ArchiveTopicCard,
  VideoChapter,
  VideoInfo,
} from '../../types/api';

export type ExploreMoment = ArchiveEvidenceMoment & { headline: string; chapter?: boolean };

const MIN_SPACING_MS = 120_000;
const ICE_CONTEXT =
  /\b(?:immigration|deport\w*|detention|customs enforcement|ice (?:agents|officers|raids))\b/i;
const LITERAL_ICE = /\b(?:ice (?:cream|cubes?|water|skating|packs?)|(?:on|with|over) ice)\b/i;
const GENERIC_CHAPTER =
  /^(?:chapter|(?:transcript )?section|segment|part)(?: \d+)?$|^(?:opening|intro(?:duction)?|outro|welcome(?: (?:back|to the stream))?)$/i;

function words(text: string) {
  return text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) ?? [];
}

function cleanText(text: string) {
  return text.replace(/>>/g, ' ').replace(/\s+/g, ' ').trim();
}

function excerptHeadline(text: string) {
  return text.length <= 100 ? text : `${text.slice(0, 99).replace(/\s+\S*$/, '')}…`;
}

function hasAgencyContext(text: string) {
  return ICE_CONTEXT.test(text) || (/\bICE\b/.test(text) && !LITERAL_ICE.test(text));
}

export function isPlayable(video: VideoInfo): boolean {
  return (
    video.broadcast_kind !== 'no_stream' &&
    Boolean(video.id?.trim() && video.youtube_id?.trim()) &&
    !(!video.broadcast_kind && /\bno\s+stream\b/i.test(video.title ?? ''))
  );
}

function validMoment({ video, start_ms, end_ms }: ArchiveEvidenceMoment) {
  return (
    isPlayable(video) &&
    Number.isSafeInteger(start_ms) &&
    Number.isSafeInteger(end_ms) &&
    start_ms >= 0 &&
    end_ms > start_ms
  );
}

export function selectMoments(
  evidence: ArchiveEvidenceMoment[],
  topics: ArchiveTopicCard[],
  chapters: { video: VideoInfo; chapters: VideoChapter[] }[],
  limit = 8
): ExploreMoment[] {
  const size = Math.floor(limit);
  if (!Number.isFinite(size) || size <= 0) return [];

  const ranked: { moment: ExploreMoment; score: number }[] = [];

  function add(evidence: ArchiveEvidenceMoment, title = '') {
    if (!validMoment(evidence)) return;
    const text = cleanText(evidence.snippet);
    const wordCount = words(text).length;
    if (wordCount < 3) return;
    if (
      /^(?:ice|u\.?s\.? ice|immigration and customs enforcement)$/i.test(
        evidence.topic?.trim() ?? ''
      ) &&
      !hasAgencyContext(text)
    )
      return;

    const sentence = text
      .split(/(?<=[.!?]["'”’)]?)\s+/)
      .find((part) => /[.!?]["'”’)]?$/.test(part) && words(part).length >= 6);
    const chapter = Boolean(title && wordCount >= 8);
    ranked.push({
      moment: {
        ...evidence,
        headline: chapter ? title : excerptHeadline(sentence ?? text),
        ...(chapter && { chapter: true }),
      },
      score: Math.min(wordCount, 24) + (sentence ? 16 : 0) + (chapter ? 26 : 0),
    });
  }

  for (const moment of evidence) add(moment);
  for (const topic of topics) {
    if (topic.status && topic.status !== 'published') continue;
    for (const moment of topic.evidence) add({ ...moment, topic: moment.topic || topic.label });
  }

  for (const { video, chapters: videoChapters } of chapters) {
    for (const chapter of videoChapters) {
      if (chapter.status !== 'published') continue;
      const title = cleanText(chapter.title).replace(/^Opening:\s*/i, '');
      const meaningfulTitle =
        chapter.source !== 'transcript' && words(title).length >= 2 && !GENERIC_CHAPTER.test(title);
      for (const citation of chapter.evidence) {
        if (citation.start_ms < chapter.start_ms || citation.start_ms >= chapter.end_ms) continue;
        const usableTitle =
          meaningfulTitle && (!/\bICE\b/.test(title) || hasAgencyContext(citation.text));
        add(
          {
            video,
            start_ms: citation.start_ms,
            end_ms: citation.end_ms,
            snippet: citation.text,
          },
          usableTitle ? title : ''
        );
      }
    }
  }

  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      (b.moment.video.broadcast_date ?? '').localeCompare(a.moment.video.broadcast_date ?? '') ||
      a.moment.video.id.localeCompare(b.moment.video.id) ||
      a.moment.start_ms - b.moment.start_ms ||
      b.moment.end_ms - a.moment.end_ms ||
      a.moment.headline.localeCompare(b.moment.headline) ||
      a.moment.snippet.localeCompare(b.moment.snippet) ||
      (a.moment.topic ?? '').localeCompare(b.moment.topic ?? '')
  );

  const selected: ExploreMoment[] = [];
  const days = new Set<string>();
  const byVideo = new Map<string, ExploreMoment[]>();
  // Use new dates first, then other broadcasts, then spaced citations from the same broadcast.
  for (const pass of ['day', 'video', 'any']) {
    for (const { moment } of ranked) {
      const { youtube_id, broadcast_date } = moment.video;
      const previous = byVideo.get(youtube_id) ?? [];
      if (pass !== 'any' && previous.length) continue;
      if (pass === 'day' && broadcast_date && days.has(broadcast_date)) continue;
      if (
        previous.some(
          (other) =>
            (moment.chapter && other.chapter && moment.headline === other.headline) ||
            (moment.start_ms < other.end_ms + MIN_SPACING_MS &&
              other.start_ms < moment.end_ms + MIN_SPACING_MS)
        )
      )
        continue;

      selected.push(moment);
      if (selected.length === size) return selected;
      byVideo.set(youtube_id, [...previous, moment]);
      if (broadcast_date) days.add(broadcast_date);
    }
  }

  return selected;
}
