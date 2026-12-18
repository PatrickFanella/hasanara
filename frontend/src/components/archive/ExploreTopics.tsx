import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../services';
import type { ArchiveTopicCard, ExploreIntelligenceResponse } from '../../types/api';
import { selectMoments } from '../../features/archive/exploreMoments';
import { formatDate, formatTimestamp, videoDate } from '../../features/archive/format';
import { evidenceHref, topicHref, topicKindLabel } from '../../features/archive/exploreModel';
import { AsyncError } from '../async/AsyncFeedback';

type Props = {
  data: ExploreIntelligenceResponse;
  topics: ArchiveTopicCard[];
  directory?: boolean;
};

export default function ExploreTopics({ data, topics, directory = false }: Props) {
  const [term, setTerm] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const needle = term.trim().toLowerCase();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(needle), 250);
    return () => window.clearTimeout(timer);
  }, [needle]);
  const labels = useInfiniteQuery({
    queryKey: ['explore-directory', search],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api.listDiscovery('topics', 50, pageParam, signal, search),
    getNextPageParam: (page) =>
      page.page_info.has_next_page ? page.page_info.next_cursor : undefined,
    enabled: directory,
    retry: false,
  });
  const remote =
    labels.data?.pages.flatMap((page) =>
      page.items.flatMap((item) => (item.kind === 'topic' ? [item.topic] : []))
    ) ?? [];
  const cards = [...remote, ...topics].filter((card) =>
    [card.label, card.slug, ...(card.aliases ?? [])].some((name) =>
      name.toLowerCase().includes(needle)
    )
  );
  const entries = [
    ...(data.people ?? []).map((person) => ({
      label: person.display_name,
      kind: 'Person',
      slug: '',
    })),
    ...(data.tags ?? []).map((tag) => ({ label: tag.label, kind: 'Tag', slug: '' })),
  ].filter((entry) => entry.label.toLowerCase().includes(needle));
  const unique = new Map(
    entries.map((entry) => [entry.kind + ':' + entry.label.toLowerCase(), entry])
  );
  for (const card of cards) {
    const kind = topicKindLabel(card.kind);
    const key = kind + ':' + card.label.toLowerCase();
    if (!unique.get(key)?.slug) unique.set(key, { kind, label: card.label, slug: card.slug });
  }
  const filtered = [...unique.values()];
  if (!directory && !unique.size) return null;
  const period = directory || data.selected_period?.recurring_month ? null : data.selected_period;
  const previews = directory ? selectMoments([], cards, [], 3) : [];
  const shown = directory || expanded ? filtered : filtered.slice(0, 10);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          {directory ? 'Topics & people' : `In rotation${period ? ' · ' + period.label : ''}`}
        </h2>
        {directory ? (
          <label className="w-full sm:w-80">
            <span className="sr-only">Filter topics and people</span>
            <input
              type="search"
              className="form-control min-h-11 w-full"
              placeholder="Filter topics and people"
              maxLength={120}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
        ) : (
          <Link
            className="action-link inline-flex min-h-11 items-center text-sm"
            to="/explore?view=topics"
          >
            Archive directory →
          </Link>
        )}
      </div>
      {period && (
        <p className="text-sm text-muted">
          Choose a subject to search transcripts uploaded during this period.
        </p>
      )}
      {directory && (labels.isLoading || search !== needle) && (
        <p role="status">Loading the directory…</p>
      )}
      {directory && labels.isError && (
        <AsyncError
          onRetry={() =>
            void (labels.isFetchNextPageError ? labels.fetchNextPage() : labels.refetch())
          }
        >
          More topics could not be loaded.
        </AsyncError>
      )}
      {previews.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {previews.map((moment) => (
            <Link
              key={evidenceHref(moment)}
              to={evidenceHref(moment)}
              className="group min-w-0 border border-border bg-surface p-4 hover:border-accent"
            >
              <span className="archive-eyebrow">{moment.topic || 'From the archive'}</span>
              <blockquote className="my-3 line-clamp-3 font-serif text-base leading-snug">
                “{moment.snippet}”
              </blockquote>
              <span className="text-xs text-muted">
                {formatDate(videoDate(moment.video))} ·{' '}
                <span className="font-mono text-accent group-hover:underline">
                  {formatTimestamp(moment.start_ms)}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-2">
        {shown.map(({ label, kind, slug }) => {
          const href = period
            ? '/search?' +
              new URLSearchParams({
                q: label,
                date_from: period.date_from,
                date_to: period.date_to,
              })
            : topicHref(label) +
              (slug && slug !== label.toLowerCase() ? '?entity=' + encodeURIComponent(slug) : '');
          return (
            <li key={kind + label} className="min-w-0">
              <Link
                to={href}
                className="inline-flex min-h-11 max-w-full flex-wrap items-center gap-x-2 border border-border bg-surface px-3 py-1 font-semibold wrap-anywhere hover:border-accent hover:text-accent"
              >
                {kind === 'Tag' ? '#' : ''}
                {label}
                {kind !== 'Tag' && kind !== 'Topic' && (
                  <span className="text-xs font-normal text-subtle">{kind}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {directory && !shown.length && !labels.isLoading && !labels.isError && search === needle && (
        <p role="status">No matching topics in this list.</p>
      )}
      {directory && search === needle && labels.hasNextPage && (
        <button
          className="btn-secondary"
          disabled={labels.isFetching}
          onClick={() => void labels.fetchNextPage()}
        >
          Load more topics
        </button>
      )}
      {directory && term.trim() && (
        <Link className="action-link ml-2" to={`/search?q=${encodeURIComponent(term.trim())}`}>
          Search transcripts for “{term.trim()}”
        </Link>
      )}
      {!directory && filtered.length > 10 && (
        <button
          className="action-link min-h-11 text-sm"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show fewer subjects' : 'Show all subjects'}
        </button>
      )}
    </section>
  );
}
