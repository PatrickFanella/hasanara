import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  allEventsHref,
  eventCollections,
  eventPeriodHref,
  eventPhaseLabels,
  filterEventCollections,
  formatEventDates,
} from '../../features/archive/exploreEvents';
import type { ArchivePeriodOption } from '../../types/api';
import { AsyncError, AsyncStatus } from '../async/AsyncFeedback';

type ExploreEventsProps = {
  periods: ArchivePeriodOption[];
  selected?: ArchivePeriodOption;
  loading: boolean;
  error: boolean;
  retry: () => void;
};

const electionDays = [
  { date: '2024-11-05', label: 'Election night · Nov 5, 2024' },
  { date: '2024-11-06', label: 'The next day · Nov 6, 2024' },
];

export default function ExploreEvents({
  periods,
  selected,
  loading,
  error,
  retry,
}: ExploreEventsProps) {
  const [query, setQuery] = useState('');
  const headingId = useId();
  const collections = eventCollections(periods, selected);
  const current = collections.find(({ windows }) =>
    windows.some(({ slug }) => slug === selected?.slug)
  );
  const feedback = error ? (
    <AsyncError onRetry={retry} retryLabel="Retry events">
      Event listings could not be loaded.
    </AsyncError>
  ) : loading ? (
    <AsyncStatus>Loading events…</AsyncStatus>
  ) : null;

  if (selected) {
    return (
      <section aria-labelledby={headingId} className="archive-section space-y-4">
        <div>
          <Link to={allEventsHref} className="metadata-link min-h-11 font-semibold">
            <span aria-hidden="true" className="mr-2">
              ←
            </span>{' '}
            All events
          </Link>
          <h2 id={headingId} className="page-title break-words">
            {selected.label}
          </h2>
          <p className="mt-1 text-sm font-medium text-subtle">{formatEventDates(selected)}</p>
          {selected.description && (
            <p className="mt-2 max-w-3xl text-sm text-muted">{selected.description}</p>
          )}
        </div>
        {feedback}
        {current && current.windows.length > 1 && (
          <nav aria-label="Event timeline">
            <ol className="grid gap-2 sm:grid-cols-3">
              {current.windows.map((period) => {
                const active = selected.slug === period.slug;
                return (
                  <li key={period.slug} className="min-w-0">
                    <Link
                      to={eventPeriodHref(period)}
                      aria-current={active ? 'page' : undefined}
                      className={`block h-full min-h-11 break-words rounded-sm border p-3 ${active ? 'border-accent bg-accent text-accent-contrast' : 'border-border bg-surface-muted text-ink hover:border-accent'}`}
                    >
                      <span className="block text-xs font-bold uppercase tracking-wide">
                        {eventPhaseLabels[period.kind]}
                      </span>
                      <span className="mt-1 block text-sm font-semibold">{period.label}</span>
                      <span className={`mt-1 block text-xs ${active ? '' : 'text-subtle'}`}>
                        {formatEventDates(period)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
        {current?.stem === '2024-election' && (
          <nav aria-label="Election recordings" className="flex flex-wrap gap-2">
            {electionDays.map(({ label, date }) => (
              <Link
                key={date}
                to={`/episodes?date_from=${date}&date_to=${date}`}
                className="btn-secondary inline-flex min-h-11 items-center px-3 text-sm"
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </section>
    );
  }

  const results = filterEventCollections(collections, query);
  return (
    <section aria-labelledby={headingId} className="archive-section space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h2 id={headingId} className="page-title">
          Events
        </h2>
        <label className="min-w-0 w-full sm:w-72">
          <span className="meta-label">Search events</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="form-control mt-1 min-h-11 w-full"
          />
        </label>
      </div>
      {feedback}
      {results.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {results.map(({ primary, windows }) => (
            <li key={primary.slug} className="min-w-0">
              <Link
                to={eventPeriodHref(primary)}
                className="group block h-full min-h-11 break-words rounded-sm border border-border bg-surface-muted p-4 hover:border-accent"
              >
                <p className="text-xs font-medium text-subtle">{formatEventDates(primary)}</p>
                <h3 className="mt-1.5 flex items-start justify-between gap-3 text-base font-bold text-ink group-hover:text-accent">
                  <span>{primary.label}</span>
                  <span aria-hidden="true" className="text-accent">
                    ↗
                  </span>
                </h3>
                {primary.description && (
                  <p className="mt-2 text-sm leading-5 text-muted">{primary.description}</p>
                )}
                {windows.length > 1 && (
                  <p className="mt-3 text-xs font-medium text-subtle">
                    {[...new Set(windows.map(({ kind }) => eventPhaseLabels[kind]))].join(' · ')}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        !feedback && (
          <AsyncStatus>
            {query.trim() ? 'No events match your search.' : 'No events are in the archive yet.'}
          </AsyncStatus>
        )
      )}
    </section>
  );
}
