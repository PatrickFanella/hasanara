import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../services';
import type { ArchiveEvidenceMoment, ArchiveTopicCard, VideoInfo } from '../../types/api';
import { evidenceHref } from '../../features/archive/exploreModel';
import {
  formatDate,
  formatTimestamp,
  formatVideoTitle,
  videoDate,
} from '../../features/archive/format';
import {
  isPlayable,
  selectMoments,
  type ExploreMoment,
} from '../../features/archive/exploreMoments';

function Thumbnail({ moment }: { moment: ExploreMoment }) {
  return (
    <div className="relative min-w-0 overflow-hidden bg-surface-muted">
      <img
        alt=""
        width="480"
        height="270"
        className="aspect-video h-full w-full object-cover"
        src={`https://i.ytimg.com/vi/${moment.video.youtube_id}/hqdefault.jpg`}
      />
      <span className="absolute right-1 bottom-1 bg-black/85 px-1.5 py-0.5 font-mono text-xs text-white">
        {formatTimestamp(moment.start_ms)}
      </span>
    </div>
  );
}

function citationLabel(moment: ExploreMoment) {
  return `Open cited moment at ${formatTimestamp(moment.start_ms)} in ${formatVideoTitle(moment.video.title, videoDate(moment.video))}`;
}

function Feature({ moment }: { moment: ExploreMoment }) {
  const [copy, setCopy] = useState('Copy link');
  const href = evidenceHref(moment);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
      setCopy('Link copied');
    } catch {
      setCopy('Copy failed. Try again');
    }
  }
  return (
    <article className="archive-masthead grid min-w-0 md:grid-cols-[46%_1fr]">
      <Thumbnail moment={moment} />
      <div className="min-w-0 self-center p-4 md:p-6">
        <div className="archive-eyebrow">In focus · {formatDate(videoDate(moment.video))}</div>
        <div aria-live="polite" aria-atomic="true">
          <h2
            className={
              moment.chapter || moment.topic
                ? 'mt-2 line-clamp-2 text-2xl leading-tight font-bold tracking-tight text-balance lg:text-3xl'
                : 'sr-only'
            }
          >
            {moment.chapter
              ? moment.headline
              : moment.topic || formatVideoTitle(moment.video.title, videoDate(moment.video))}
          </h2>
          <blockquote
            className={`mt-3 font-serif leading-snug ${moment.chapter || moment.topic ? 'line-clamp-3 text-lg text-muted' : 'line-clamp-4 text-xl text-ink lg:text-2xl'}`}
          >
            “{moment.snippet}”
          </blockquote>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link
            to={href}
            aria-label={citationLabel(moment)}
            className="btn after:absolute after:inset-0 after:content-['']"
          >
            Play from <span className="font-mono">{formatTimestamp(moment.start_ms)}</span>
          </Link>
          <button
            type="button"
            className="action-link relative min-h-11 text-sm"
            onClick={copyLink}
            aria-live="polite"
          >
            {copy}
          </button>
          <Link
            to={`/v/${moment.video.id}`}
            className="action-link relative inline-flex min-h-11 items-center text-sm"
          >
            Full broadcast
          </Link>
        </div>
      </div>
    </article>
  );
}

type Props = {
  videos: VideoInfo[];
  evidence: ArchiveEvidenceMoment[];
  topics: ArchiveTopicCard[];
};

export default function ExploreMoments({ videos, evidence, topics }: Props) {
  const [selection, setSelection] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const playable = videos.filter(isPlayable);
  // Bound the fan-out even for periods containing hundreds of broadcasts.
  const samples = [
    ...new Map(playable.map((video) => [video.broadcast_date || video.id, video])).values(),
  ].slice(0, 3);
  const queries = useQueries({
    queries: samples.map((video) => ({
      queryKey: ['explore-chapters', video.id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.getVideoChapters(video.id, AbortSignal.any([signal, AbortSignal.timeout(4000)])),
      staleTime: 300_000,
      retry: false,
    })),
  });
  const chapters = queries.flatMap(({ data }, i) =>
    data ? [{ video: samples[i], chapters: data.chapters }] : []
  );
  const moments = selectMoments(evidence, topics, chapters);
  // Keep a citation from moving under the pointer while other chapters load.
  if (queries.some((q) => q.isPending))
    return (
      <div role="status" className="archive-masthead grid min-h-72 place-items-center text-muted">
        Finding moments…
      </div>
    );
  const featured = moments.find((m) => evidenceHref(m) === selection) ?? moments[0];
  if (!featured) return null;
  const more = moments.filter((m) => m !== featured);
  return (
    <section aria-label="Featured moments" className="min-w-0">
      <Feature moment={featured} key={evidenceHref(featured)} />
      {more.length > 0 && (
        <>
          <div className="my-2 flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="text-lg font-bold">More moments</h2>
            <button
              type="button"
              className="action-link min-h-11 text-sm"
              onClick={() =>
                setSelection(evidenceHref(more[Math.floor(Math.random() * more.length)]))
              }
            >
              Surprise me
            </button>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {more.slice(0, expanded ? more.length : 3).map((moment) => (
              <Link
                className="group grid min-w-0 grid-cols-[38%_1fr] items-start gap-3 border-t border-border pt-3"
                key={evidenceHref(moment)}
                to={evidenceHref(moment)}
                aria-label={citationLabel(moment)}
              >
                <Thumbnail moment={moment} />
                <div className="min-w-0">
                  <span className="font-mono text-xs text-subtle">
                    {formatDate(videoDate(moment.video))}
                  </span>
                  <h3 className="line-clamp-3 text-sm leading-snug font-semibold group-hover:text-accent">
                    {moment.headline}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
          {more.length > 3 && (
            <button
              type="button"
              className="action-link mt-2 min-h-11 text-sm"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show fewer moments' : 'Show more moments'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
