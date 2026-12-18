import { memo, startTransition, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { EpisodeSearchGroup, SearchHit, VideoInfo } from '../../types/api';
import {
  formatDate,
  videoDate,
  formatDuration,
  formatCount,
  formatNumber,
} from '../../features/archive/format';
import { buildPlayMatchesLink, plainTextFromSnippet } from '../../features/search/moments';
import { track } from '../../services';
import SearchMomentsList from './SearchMomentsList';

function ResultHeader({
  video,
  title,
  count,
  query,
  firstMoment,
}: {
  video?: VideoInfo;
  title: string;
  count: number;
  query: string;
  firstMoment?: SearchHit;
}) {
  return (
    <header className="search-result-head">
      <Link
        to={video ? `/v/${video.id}` : '#'}
        aria-label={`Open ${title}`}
        className="relative hidden aspect-video overflow-hidden rounded-lg border border-border bg-canvas sm:block lg:aspect-[4/3]"
      >
        {video?.youtube_id ? (
          <img
            src={`https://i.ytimg.com/vi/${video.youtube_id}/mqdefault.jpg`}
            alt=""
            className="h-full w-full object-cover opacity-80 transition-opacity hover:opacity-100"
            loading="lazy"
            width="320"
            height="180"
          />
        ) : null}
      </Link>
      <div className="min-w-0 space-y-2">
        <Link
          to={video ? `/v/${video.id}` : '#'}
          className="block text-xl font-semibold leading-6 tracking-[-0.035em] text-ink transition-colors hover:text-accent sm:text-2xl"
        >
          {title}
        </Link>
        <div className="flex flex-wrap gap-2">
          {video?.channel_name && <span className="source-pill">{video.channel_name}</span>}
          {videoDate(video) && (
            <span className="timestamp-pill">{formatDate(videoDate(video))}</span>
          )}
          {video?.duration_seconds ? (
            <span className="source-pill">{formatDuration(video.duration_seconds)}</span>
          ) : null}
        </div>
      </div>
      <div className="flex items-start justify-between gap-3 lg:block lg:text-right">
        <div>
          <div className="font-mono text-3xl font-semibold tracking-[-0.05em] text-ink">
            {formatNumber(count)}
          </div>
          <div className="meta-label mt-1">{count === 1 ? 'match' : 'matches'}</div>
        </div>
        {video && query && firstMoment && (
          <Link
            to={buildPlayMatchesLink(video.id, firstMoment, query)}
            className="action-link mt-0 inline-block text-xs lg:mt-4"
          >
            Play all matches
          </Link>
        )}
      </div>
    </header>
  );
}

type Props = {
  groups: EpisodeSearchGroup[];
  query: string;
  savedKeys: Set<string>;
  onSaveMoment: (videoId: string, moment: SearchHit) => void;
  onCopyTimestamp: (videoId: string, moment: SearchHit) => void;
  onCopyQuote: (videoId: string, moment: SearchHit, title: string) => void;
};

export default memo(function ResultList({
  groups,
  query,
  savedKeys,
  onSaveMoment,
  onCopyTimestamp,
  onCopyQuote,
}: Props) {
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [order, setOrder] = useState('');
  const [expanded, setExpanded] = useState(groups.length <= 3);

  // Paint the leading broadcasts before building controls for the rest.
  useEffect(() => {
    if (expanded) return;
    let timer: number;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => startTransition(() => setExpanded(true)), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [expanded]);

  const results = useMemo(() => {
    const needle = text.trim().toLowerCase();
    const filtered = groups.flatMap((group) => {
      const titleMatches = !needle || group.video.title?.toLowerCase().includes(needle);
      if (!source && titleMatches) return [group];
      const moments = group.moments.filter(
        (moment) =>
          (!source || moment.source === source) &&
          (titleMatches ||
            plainTextFromSnippet(moment.snippet, moment.highlights).toLowerCase().includes(needle))
      );
      if (moments.length === group.moments.length) return [group];
      return moments.length ? [{ ...group, moments }] : [];
    });
    if (order === 'matches') filtered.sort((a, b) => b.moments.length - a.moments.length);
    if (order === 'title')
      filtered.sort((a, b) => (a.video.title ?? '').localeCompare(b.video.title ?? ''));
    return filtered;
  }, [groups, text, source, order]);
  const visible = expanded ? results : results.slice(0, 3);
  const count = results.reduce((sum, group) => sum + group.moments.length, 0);
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="meta-label">Within loaded results</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <input
            type="search"
            aria-label="Filter loaded results"
            placeholder="Filter titles or transcript text…"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="form-control col-span-2 min-h-[42px] min-w-0 md:col-span-1"
          />
          <select
            aria-label="Result source"
            className="form-control min-h-[42px] min-w-0"
            value={source}
            onChange={(event) => setSource(event.target.value)}
          >
            <option value="">All sources</option>
            <option value="whisper">Transcripts</option>
            <option value="youtube">YouTube captions</option>
          </select>
          <select
            aria-label="Order loaded results"
            className="form-control min-h-[42px] min-w-0"
            value={order}
            onChange={(event) => setOrder(event.target.value)}
          >
            <option value="">Search order</option>
            <option value="matches">Most matches</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
        {(text || source || order) && (
          <div className="flex items-center justify-between gap-2 text-sm text-muted">
            <span role="status">
              {count
                ? `${formatCount(count, 'moment')} in ${formatCount(results.length, 'VOD')}`
                : 'No loaded moments match these filters.'}
            </span>
            <button
              className="action-link"
              type="button"
              onClick={() => {
                setText('');
                setSource('');
                setOrder('');
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </fieldset>
      {visible.map((group) => (
        <ResultCard
          key={group.video.id}
          group={group}
          query={query}
          savedKeys={savedKeys}
          onSaveMoment={onSaveMoment}
          onCopyQuote={onCopyQuote}
          onCopyTimestamp={onCopyTimestamp}
        />
      ))}
    </>
  );
});

const ResultCard = memo(function ResultCard({
  group,
  query,
  savedKeys,
  onSaveMoment,
  onCopyQuote,
  onCopyTimestamp,
}: Omit<Props, 'groups'> & { group: EpisodeSearchGroup }) {
  const title = group.video.title || `VOD ${group.video.id.slice(0, 8)}…`;
  return (
    <article className="search-result-card">
      <ResultHeader
        video={group.video}
        title={title}
        count={group.moments.length}
        query={query}
        firstMoment={group.moments[0]}
      />
      <SearchMomentsList
        videoId={group.video.id}
        moments={group.moments}
        fallbackTitle={title}
        query={query}
        savedKeys={savedKeys}
        onSaveMoment={onSaveMoment}
        onCopyTimestamp={onCopyTimestamp}
        onCopyQuote={onCopyQuote}
        onTrackResultClick={(videoId, moment) =>
          track({
            type: 'result_click',
            payload: { videoId, start_ms: moment.start_ms, id: moment.id },
          })
        }
      />
    </article>
  );
});
