import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../services';
import {
  buildTimestampLink,
  formatDate,
  formatTimestamp,
  videoDate,
} from '../../features/archive/format';
import { plainTextFromSnippet } from '../../features/search/moments';
import type { collections } from '../../features/archive/exploreCollections';

export default function CollectionMatches({
  collection,
}: {
  collection: (typeof collections)[number];
}) {
  const results = useQueries({
    queries: collection.queries.map((q) => ({
      queryKey: ['collection-matches', q],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.searchGrouped(
          q,
          { match_mode: 'exact_phrase', sort_by: 'date_desc', limit: 6 },
          signal
        ),
      retry: false,
    })),
  });
  const excluded = new Set([
    ...collection.moments.map((m) => m.video_id),
    ...(collection.excludeVideos ?? []),
  ]);
  const matches = results
    .flatMap(({ data }, index) =>
      (data?.groups ?? []).flatMap(({ video, moments }) => {
        const moment = moments[0];
        if (!moment || excluded.has(video.id)) return [];
        excluded.add(video.id);
        return [{ video, moment, query: collection.queries[index] }];
      })
    )
    .sort((a, b) => (videoDate(b.video) || '').localeCompare(videoDate(a.video) || ''))
    .slice(0, 6);
  if (!matches.length) return null;
  return (
    <section className="archive-section space-y-3">
      <h3 className="archive-rule-title">More from the archive</h3>
      <p className="text-sm text-muted">
        Recent transcript matches for this collection’s phrases. The picks above stay pinned.
      </p>
      <ul className="grid gap-3 md:grid-cols-2">
        {matches.map(({ video, moment, query }) => (
          <li key={video.id}>
            <Link
              className="block h-full space-y-1 border border-border p-3 hover:border-accent"
              to={buildTimestampLink(video.id, moment.start_ms)}
            >
              <div className="archive-eyebrow">
                {query} · {formatDate(videoDate(video))}
              </div>
              <div className="line-clamp-2 text-sm">
                {plainTextFromSnippet(moment.snippet, moment.highlights)}
              </div>
              <span className="font-mono text-sm text-accent">
                Play {formatTimestamp(moment.start_ms)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
