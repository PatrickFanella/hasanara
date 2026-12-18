import CollectionMatches from './CollectionMatches';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  collectionHref,
  collectionQueueItem,
  collections,
} from '../../features/archive/exploreCollections';
import { buildTimestampLink, formatDate, formatTimestamp } from '../../features/archive/format';
import { playbackQueue } from '../../services/playbackQueue';

type Collection = (typeof collections)[number];
type Moment = Collection['moments'][number];

function Thumbnail({ moment, showTime = false }: { moment: Moment; showTime?: boolean }) {
  return (
    <div className="relative aspect-video overflow-hidden bg-surface-muted">
      <img
        alt=""
        width="480"
        height="360"
        loading="lazy"
        src={`https://i.ytimg.com/vi/${moment.youtube_id}/hqdefault.jpg`}
        className="h-full w-full object-cover"
      />
      {showTime && (
        <span className="absolute right-1 bottom-1 bg-black/85 px-1.5 py-0.5 font-mono text-xs text-white">
          {formatTimestamp(moment.start_ms)}
        </span>
      )}
    </div>
  );
}

function CollectionDetail({ collection }: { collection: Collection }) {
  const [queueMessage, setQueueMessage] = useState('');

  function addToQueue() {
    try {
      const existing = playbackQueue.list();
      const additions = collection.moments
        .filter(
          (moment) =>
            !existing.some(
              (item) => item.video_id === moment.video_id && item.start_ms === moment.start_ms
            )
        )
        .map(collectionQueueItem);
      if (!additions.length) {
        setQueueMessage('All these moments are already in the playback queue.');
        return;
      }
      playbackQueue.replace([...existing, ...additions]);
      setQueueMessage(
        `${additions.length} ${additions.length === 1 ? 'moment' : 'moments'} added to the playback queue.`
      );
    } catch {
      setQueueMessage('The playback queue could not be saved.');
    }
  }

  return (
    <section aria-labelledby="collection-title" className="min-w-0 space-y-4">
      <Link to={collectionHref()} className="action-link inline-flex min-h-11 items-center">
        All collections
      </Link>
      <div className="archive-masthead p-4 sm:p-5">
        <h2 id="collection-title" className="text-2xl leading-tight font-bold tracking-tight">
          {collection.title}
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
          {collection.description}
        </p>
      </div>
      <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {collection.moments.map((moment) => {
          const href = buildTimestampLink(moment.video_id, moment.start_ms);
          return (
            <li key={href} className="min-w-0">
              <Link
                to={href}
                className="group grid h-full min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start border border-border bg-surface hover:border-accent sm:grid-cols-1"
                aria-label={`Play ${moment.title}, ${formatDate(moment.date)}, at ${formatTimestamp(moment.start_ms)}`}
              >
                <Thumbnail moment={moment} showTime />
                <div className="min-w-0 p-3">
                  <time dateTime={moment.date} className="font-mono text-xs text-subtle">
                    {formatDate(moment.date)}
                  </time>
                  <h3 className="mt-1 text-base leading-snug font-bold group-hover:text-accent">
                    {moment.title}
                  </h3>
                  <p className="mt-1 text-sm leading-snug text-muted">{moment.snippet}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" className="btn btn-secondary min-h-11" onClick={addToQueue}>
          Add all to playback queue
        </button>
        <p role="status" className="text-sm text-muted">
          {queueMessage}
        </p>
      </div>
      <CollectionMatches collection={collection} />
      <div className="grid gap-3 md:grid-cols-2">
        <section className="archive-section" aria-labelledby="collection-search-title">
          <h3 id="collection-search-title" className="archive-rule-title">
            Search for more
          </h3>
          <ul className="mt-2 flex flex-wrap gap-x-4">
            {collection.queries.map((query) => (
              <li key={query}>
                <Link
                  to={`/search?${new URLSearchParams({ q: query })}`}
                  className="action-link inline-flex min-h-11 items-center text-sm"
                >
                  {query}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="archive-section" aria-labelledby="related-collections-title">
          <h3 id="related-collections-title" className="archive-rule-title">
            Related collections
          </h3>
          <ul className="mt-2 flex flex-wrap gap-x-4">
            {collections
              .filter(({ slug }) => collection.related.includes(slug))
              .map(({ slug, title }) => (
                <li key={slug}>
                  <Link
                    to={collectionHref(slug)}
                    className="action-link inline-flex min-h-11 items-center text-sm"
                  >
                    {title}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      </div>
    </section>
  );
}

export default function ExploreCollections({ preview = false }: { preview?: boolean }) {
  const [params] = useSearchParams();
  const slug = preview ? null : params.get('collection');
  const selected = collections.find((collection) => collection.slug === slug);
  if (selected) return <CollectionDetail key={selected.slug} collection={selected} />;

  return (
    <section aria-labelledby="collection-directory-title" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="collection-directory-title" className="text-xl font-bold">
          {preview ? 'Hasan lore' : 'Browse collections'}
        </h2>
        {preview && (
          <Link
            className="action-link inline-flex min-h-11 items-center text-sm"
            to={collectionHref()}
          >
            All collections →
          </Link>
        )}
      </div>
      {slug && (
        <p className="text-sm text-muted">
          That collection is unavailable. Browse the archive collections below.
        </p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(preview ? collections.slice(0, 3) : collections).map((collection) => (
          <li key={collection.slug} className="min-w-0">
            <Link
              to={collectionHref(collection.slug)}
              className="group grid h-full min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start border border-border bg-surface hover:border-accent sm:grid-cols-1"
            >
              <Thumbnail moment={collection.moments[0]} />
              <div className="min-w-0 p-3">
                <h3 className="text-lg leading-snug font-bold group-hover:text-accent">
                  {collection.title}
                </h3>
                <p className="mt-1 text-sm leading-snug text-muted">{collection.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
