import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  api,
  apiAddFavorite,
  buildApiUrl,
  favorites,
  playbackQueue,
  track,
  useAuth,
} from '../services';
import type { ArchiveSearchFilters, MentionExportItem, SearchHit } from '../types/api';
import { buildTimestampLink, formatCount } from '../features/archive/format';
import {
  buildCurrentFilters,
  DEFAULT_PAGE_SIZE,
  PAGE_SIZES,
  readFilters,
  serializeFilters,
} from '../features/search/filters';
import { useArchiveSearch } from '../features/search/useArchiveSearch';
import { buildQuoteText, plainTextFromSnippet } from '../features/search/moments';
import { useQuery } from '@tanstack/react-query';
import ResultList from '../components/archive/ResultList';
import { SearchFiltersPanel } from '../components/archive';
import SearchInsights from '../components/archive/SearchInsights';

async function copyText(text: string) {
  if (!navigator.clipboard) throw new Error('Clipboard unavailable');
  await navigator.clipboard.writeText(text);
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const searchKey = params.toString();
  const filters = useMemo(() => readFilters(new URLSearchParams(searchKey)), [searchKey]);
  const [q, setQ] = useState(filters.q);
  const [dateFrom, setDateFrom] = useState(filters.date_from ?? '');
  const [dateTo, setDateTo] = useState(filters.date_to ?? '');
  const [matchMode, setMatchMode] = useState<NonNullable<ArchiveSearchFilters['match_mode']>>(
    filters.match_mode ?? 'topic'
  );
  const [draftSortBy, setSortBy] = useState<NonNullable<ArchiveSearchFilters['sort_by']>>(
    filters.sort_by ?? 'relevance'
  );
  // Submitted searches take their order from the URL, including rapid back/forward navigation.
  const sortBy = filters.q.trim() ? (filters.sort_by ?? 'relevance') : draftSortBy;
  const [actionError, setActionError] = useState<string | null>(null);
  const [operationFeedback, setOperationFeedback] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<MentionExportItem[]>(() => playbackQueue.list());
  const { user } = useAuth();
  const {
    shouldFetch,
    suggestedSearches,
    grouped,
    loading,
    loadingMore,
    canLoadMore,
    loadMore,
    retrySearch,
    queryError,
  } = useArchiveSearch(filters);
  const canSubmitSearch = Boolean(q.trim());
  const intelligence = useQuery({
    queryKey: ['archive-intelligence'],
    queryFn: () => api.getExploreIntelligence(),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  useLayoutEffect(() => {
    setQ(filters.q);
    setDateFrom(filters.date_from ?? '');
    setDateTo(filters.date_to ?? '');
    setMatchMode(filters.match_mode ?? 'topic');
  }, [filters.date_from, filters.date_to, filters.match_mode, filters.q]);

  useLayoutEffect(() => {
    setSortBy(filters.sort_by ?? 'relevance');
  }, [filters.sort_by]);

  const error = actionError ?? queryError;

  function changeSort(value: NonNullable<ArchiveSearchFilters['sort_by']>) {
    setSortBy(value);
    if (shouldFetch) {
      setParams(serializeFilters({ ...filters, sort_by: value, offset: undefined }));
    }
  }

  function submitFilters(event: FormEvent) {
    event.preventDefault();
    if (!canSubmitSearch) return;
    const submitted = {
      q,
      match_mode: matchMode,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      sort_by: sortBy,
      video_id: filters.video_id,
      limit: filters.limit,
    };
    setParams(serializeFilters(submitted));
  }

  function resetFilters() {
    setQ('');
    setDateFrom('');
    setDateTo('');
    setMatchMode('topic');
    setSortBy('relevance');
    setParams(new URLSearchParams());
  }

  const groupedGroups = grouped?.groups ?? [];
  const totalMoments = grouped?.total_moments ?? 0;
  const totalVideos = grouped?.total_videos ?? 0;
  const pageSize = filters.limit ?? DEFAULT_PAGE_SIZE;

  const saveMoment = useCallback(
    async (videoId: string, moment: SearchHit) => {
      const key = `${videoId}:${moment.start_ms}:${moment.end_ms}`;
      const text = plainTextFromSnippet(moment.snippet, moment.highlights);
      try {
        if (user)
          await apiAddFavorite({
            video_id: videoId,
            start_ms: moment.start_ms,
            end_ms: moment.end_ms,
            text,
          });
        else
          favorites.toggle({
            videoId,
            segIndex: moment.id,
            startMs: moment.start_ms,
            endMs: moment.end_ms,
            text,
            source: moment.source,
          });
        setSavedKeys((current) => new Set([...current, key]));
        setOperationFeedback('Moment saved.');
        track({ type: 'favorite_add', payload: { videoId, start_ms: moment.start_ms } });
      } catch (err) {
        console.error('Failed to save moment', err);
        setActionError('Could not save this moment. Sign in again or try later.');
      }
    },
    [user]
  );

  const copyMomentTimestamp = useCallback(async (videoId: string, moment: SearchHit) => {
    try {
      await copyText(
        `${window.location.origin}${buildTimestampLink(videoId, moment.start_ms, moment.source)}`
      );
      setOperationFeedback('Timestamp link copied.');
    } catch {
      setActionError('The timestamp link could not be copied.');
    }
  }, []);

  const copyMomentQuote = useCallback(async (videoId: string, moment: SearchHit, title: string) => {
    try {
      await copyText(buildQuoteText(videoId, moment, title));
      setOperationFeedback('Quote copied.');
    } catch {
      setActionError('The quote could not be copied.');
    }
  }, []);

  const relatedTerms = useMemo(() => {
    const needle = filters.q.trim().toLowerCase();
    const terms: string[] = [];
    for (const card of intelligence.data?.topic_cards ?? []) {
      const names = [card.label, ...(card.aliases ?? [])].map((name) => name.toLowerCase());
      if (needle && names.some((name) => name.includes(needle) || needle.includes(name)))
        terms.push(...(card.related_topics ?? []));
      else if (card.related_topics?.some((topic) => topic.toLowerCase() === needle))
        terms.push(card.label);
    }
    terms.push(...suggestedSearches.map((item) => item.term));
    const seen = new Set([needle]);
    return terms.filter((term) => {
      const key = term.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [filters.q, intelligence.data?.topic_cards, suggestedSearches]);

  const exportParams = useMemo(() => {
    const value = serializeFilters({ ...filters, limit: 5000, offset: undefined });
    value.set('format', 'json');
    return value;
  }, [filters]);

  async function queueEveryMention() {
    try {
      const response = await api.getMentionCollection(filters.q, filters);
      setQueue(playbackQueue.replace(response.items));
      setOperationFeedback(`${response.items.length} mentions added to the playback queue.`);
    } catch {
      setActionError('The playback queue could not be created.');
    }
  }

  return (
    <div className="space-y-5 lg:space-y-7">
      <section
        className="archive-masthead search-hero"
        data-compact={shouldFetch ? 'true' : undefined}
      >
        <div className="relative z-10 mx-auto max-w-5xl space-y-6">
          <div className="search-hero-copy">
            <div className="archive-eyebrow">Transcript search</div>
            <h1 className="page-title mt-2">Search the record.</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
              Enter a topic or exact phrase. Results are grouped by broadcast and open directly at
              the matching transcript moment.
            </p>
          </div>
          <SearchFiltersPanel
            q={q}
            dateFrom={dateFrom}
            dateTo={dateTo}
            matchMode={matchMode}
            sortBy={sortBy}
            loading={loading}
            canSubmitSearch={canSubmitSearch}
            onQChange={setQ}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onMatchModeChange={setMatchMode}
            onSortByChange={changeSort}
            onSubmit={submitFilters}
            onReset={resetFilters}
          />
        </div>
      </section>

      {error && (
        <div
          className="alert-warning flex flex-wrap items-center justify-between gap-3"
          role="alert"
        >
          {error}
          {queryError && (
            <button type="button" className="btn-secondary" onClick={() => void retrySearch()}>
              Retry search
            </button>
          )}
        </div>
      )}
      {operationFeedback && (
        <div className="text-sm text-success" role="status">
          {operationFeedback}
        </div>
      )}

      {shouldFetch ? (
        <div className="search-workspace">
          <div className="min-w-0 space-y-4">
            <section className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="archive-eyebrow">Search report</div>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.045em] text-ink">
                  “{filters.q}”
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
                <span>
                  {loading
                    ? 'Scanning transcripts…'
                    : queryError && !grouped
                      ? 'Search results unavailable'
                      : `Showing ${formatCount(totalMoments, 'moment')} in ${formatCount(totalVideos, 'VOD')}`}
                </span>
                <label className="flex items-center gap-2">
                  Per page
                  <select
                    className="form-control min-h-[40px] w-auto"
                    value={pageSize}
                    onChange={(event) =>
                      setParams(
                        serializeFilters({
                          ...filters,
                          limit: Number(event.target.value),
                          offset: undefined,
                        })
                      )
                    }
                  >
                    {PAGE_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            {loading && (
              <div
                className="search-result-card animate-pulse p-6"
                role="status"
                aria-live="polite"
              >
                <div className="h-4 w-24 rounded bg-surface-muted" />
                <div className="mt-4 h-7 w-2/3 rounded bg-surface-muted" />
                <div className="mt-8 space-y-3">
                  <div className="h-20 rounded bg-surface-muted" />
                  <div className="h-20 rounded bg-surface-muted" />
                </div>
                <span className="sr-only">Searching the archive…</span>
              </div>
            )}

            {!loading && groupedGroups.length > 0 && (
              <ResultList
                key={searchKey}
                groups={groupedGroups}
                query={filters.q}
                savedKeys={savedKeys}
                onSaveMoment={saveMoment}
                onCopyTimestamp={copyMomentTimestamp}
                onCopyQuote={copyMomentQuote}
              />
            )}

            {!loading && !queryError && groupedGroups.length === 0 && (
              <div className="archive-section py-14 text-center">
                <div className="font-mono text-4xl text-subtle">∅</div>
                <h3 className="mt-4 text-xl font-semibold text-ink">No transcript matches</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                  Try fewer words, remove the date range, or open one of the suggested searches.
                </p>
              </div>
            )}
            {canLoadMore && (
              <div className="pt-2">
                <button
                  type="button"
                  className="btn"
                  disabled={loadingMore}
                  onClick={() => loadMore()}
                >
                  {loadingMore ? 'Loading more…' : `Load ${pageSize} more`}
                </button>
              </div>
            )}
          </div>

          <section aria-label="Search context" className="search-rail">
            {!loading && (
              <SearchInsights query={filters.q} groups={groupedGroups} related={relatedTerms} />
            )}
            <section className="archive-section space-y-4">
              <div className="archive-rule-title">Research tools</div>
              {!loading && totalMoments === 0 ? (
                <p className="text-sm text-muted">
                  Exports, the playback queue and the mention map need at least one matching moment.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2" aria-label="Every mention exports">
                    {(['json', 'csv', 'm3u'] as const).map((format) => {
                      const params = new URLSearchParams(exportParams);
                      params.set('format', format);
                      return (
                        <a
                          key={format}
                          className="action-link"
                          href={buildApiUrl('search/mentions/export', params)}
                        >
                          Export {format.toUpperCase()}
                        </a>
                      );
                    })}
                  </div>
                  <button type="button" className="action-link" onClick={queueEveryMention}>
                    Add every mention to queue
                  </button>
                  <Link
                    to={`/topics/${encodeURIComponent(filters.q)}`}
                    className="block rounded-lg border border-border bg-surface-muted p-3 text-sm text-ink transition-colors hover:border-accent/50"
                  >
                    <strong className="block">Mention map</strong>
                    <span className="mt-1 block text-xs leading-5 text-muted">
                      See this topic across time and broadcasts.
                    </span>
                  </Link>
                </>
              )}
              <Link
                to={`/saved?${buildCurrentFilters(q, dateFrom, dateTo, sortBy, filters).toString()}`}
                className="block rounded-lg border border-border bg-surface-muted p-3 text-sm text-ink transition-colors hover:border-accent/50"
              >
                <strong className="block">Save this query</strong>
                <span className="mt-1 block text-xs leading-5 text-muted">
                  Keep these filters for your account.
                </span>
              </Link>
            </section>

            {queue.length > 0 && (
              <section className="archive-section space-y-4" aria-labelledby="playback-queue-title">
                <div className="flex items-center justify-between gap-3">
                  <div id="playback-queue-title" className="archive-rule-title">
                    Playback queue
                  </div>
                  <button
                    type="button"
                    className="action-link"
                    onClick={() => setQueue(playbackQueue.clear())}
                  >
                    Clear
                  </button>
                </div>
                <ol className="space-y-3">
                  {queue.map((item, index) => (
                    <li
                      key={`${item.video_id}:${item.start_ms}:${index}`}
                      className="border-b border-border pb-3"
                    >
                      <Link className="block text-sm font-semibold text-ink" to={item.deep_link}>
                        {item.video_title} at {Math.floor(item.start_ms / 1000)}s
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs text-muted">{item.snippet}</p>
                      <button
                        type="button"
                        className="action-link mt-2"
                        onClick={() => setQueue(playbackQueue.remove(index))}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </section>
        </div>
      ) : (
        <section className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
          <div className="archive-section py-10 sm:py-14">
            <div className="max-w-xl">
              <div className="archive-eyebrow">Start with a question</div>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-0.045em] text-ink">
                What are you trying to find?
              </h2>
              <p className="mt-3 text-base leading-7 text-muted">
                Broad subjects reveal a topic history. Exact phrases work best when you remember a
                particular line.
              </p>
            </div>
          </div>
          <div className="archive-section">
            <div className="archive-rule-title">Suggested searches</div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              {suggestedSearches.slice(0, 8).map((item, index) => (
                <Link
                  key={item.term}
                  to={`/search?q=${encodeURIComponent(item.term)}`}
                  className="rounded-lg border border-border bg-surface-muted p-3 transition-colors hover:border-accent/50"
                >
                  <span className="font-mono text-[9px] text-subtle">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="mt-2 block text-sm font-semibold text-ink">{item.term}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
