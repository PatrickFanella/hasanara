import { lazy, Suspense, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../services';
import type { ArchivePeriodOption, ExploreIntelligenceResponse, VideoInfo } from '../types/api';
import { AsyncError, AsyncStatus } from '../components/async/AsyncFeedback';
import ArchiveRewind from '../components/archive/ArchiveRewind';
import ExploreCollections from '../components/archive/ExploreCollections';
import ExploreCompare from '../components/archive/ExploreCompare';
import ExploreEvents from '../components/archive/ExploreEvents';
import ExploreMoments from '../components/archive/ExploreMoments';
import ExploreTimeline from '../components/archive/ExploreTimeline';
import ExploreTopics from '../components/archive/ExploreTopics';
import PeriodVods from '../components/archive/PeriodVods';
import {
  normalizePeriodKind,
  PERIOD_OPTION_FETCH_LIMIT,
  uniquePeriodOptions,
} from '../features/archive/exploreModel';
import {
  allEventsHref,
  eventCollections,
  eventPeriodHref,
  formatEventDates,
} from '../features/archive/exploreEvents';
import { isPlayable } from '../features/archive/exploreMoments';
import { formatCoverage, formatDate, videoDate } from '../features/archive/format';

const ExploreTrends = lazy(() => import('../components/archive/ExploreTrends'));

const views = [
  ['discover', 'Discover', '/explore'],
  ['events', 'Events', allEventsHref],
  ['topics', 'Topics', '/explore?view=topics'],
  ['timeline', 'Timeline', '/explore?kind=month'],
  ['collections', 'Collections', '/explore?view=collections'],
  ['trends', 'Trends', '/explore?view=trends'],
  ['compare', 'Then & now', '/explore?view=compare'],
] as const;
const eventKinds = ['event', 'leadup', 'fallout'];

function FeaturedEvents({ periods }: { periods: ArchivePeriodOption[] }) {
  const events = eventCollections(periods).filter(({ primary }) => primary.kind === 'event');
  const election = events.find((event) => event.stem === '2024-election');
  const picks = (
    election ? [election, ...events.filter((event) => event !== election)] : events
  ).slice(0, 3);
  if (!picks.length) return null;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between">
        <h2 className="text-xl font-bold">Revisit an event</h2>
        <Link to={allEventsHref} className="action-link inline-flex min-h-11 items-center text-sm">
          All events →
        </Link>
      </div>
      <div className="grid gap-px border border-border bg-border sm:grid-cols-3">
        {picks.map(({ primary }) => (
          <Link
            to={eventPeriodHref(primary)}
            key={primary.slug}
            className="group bg-surface p-4 hover:bg-surface-muted"
          >
            <span className="archive-eyebrow">{formatEventDates(primary)}</span>
            <h3 className="my-2 text-lg leading-tight font-bold group-hover:text-accent">
              {primary.label}
            </h3>
            <p className="text-sm text-muted">{primary.description}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

type EditionProps = {
  data?: ExploreIntelligenceResponse;
  discover: boolean;
  periods: ArchivePeriodOption[];
  from: string;
  to: string;
  groupBy?: 'week' | 'month';
};

function Edition({ data, discover, periods, from, to, groupBy }: EditionProps) {
  const [videos, setVideos] = useState<VideoInfo[]>([]);
  const period = data?.selected_period;
  const record = data?.periods.find((item) => item.period === period?.slug);
  const coverage = formatCoverage(period?.coverage ?? record?.coverage);
  const topics = uniqueTopics(data);
  const samples = record?.videos.some(isPlayable) ? record.videos : videos;
  // Recurring holidays have a placeholder year. Link only the actual broadcast dates.
  const recurringDates =
    period?.recurring_month && period.recurring_day
      ? [
          ...new Set(
            [...samples, ...(record?.evidence ?? []).map((item) => item.video)]
              .filter(isPlayable)
              .flatMap((video) => {
                const date = videoDate(video)?.slice(0, 10);
                return date &&
                  Number(date.slice(5, 7)) === period.recurring_month &&
                  Number(date.slice(8)) === period.recurring_day
                  ? [date]
                  : [];
              })
          ),
        ]
          .sort()
          .reverse()
      : null;
  return (
    <>
      <ExploreMoments videos={samples} topics={topics} evidence={record?.evidence ?? []} />
      {data && <ExploreTopics topics={topics} data={data} />}
      {discover && (
        <>
          <ExploreCollections preview />
          <FeaturedEvents periods={periods} />
          <ArchiveRewind />
        </>
      )}
      <section className="border-t border-border pt-4">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold">{period?.label ?? 'Broadcasts'}</h2>
          {coverage && <span className="text-sm text-subtle">{coverage}</span>}
        </div>
        {recurringDates ? (
          <div className="flex flex-wrap gap-2">
            {recurringDates.length ? (
              recurringDates.map((date) => (
                <Link
                  className="btn-secondary"
                  key={date}
                  to={`/episodes?date_from=${date}&date_to=${date}`}
                >
                  {formatDate(date)}
                </Link>
              ))
            ) : (
              <p role="status">No featured broadcasts available for this date.</p>
            )}
          </div>
        ) : (
          <PeriodVods dateFrom={from} dateTo={to} onFirstPage={setVideos} groupBy={groupBy} />
        )}
      </section>
    </>
  );
}

function uniqueTopics(data?: ExploreIntelligenceResponse) {
  const record = data?.periods.find((item) => item.period === data.selected_period?.slug);
  const cards = [...(record?.top_topics ?? []), ...(data?.topic_cards ?? [])];
  return cards.filter((card, i) => cards.findIndex((item) => item.slug === card.slug) === i);
}

export default function ExplorePage() {
  const [params] = useSearchParams();
  const slug = params.get('period') || undefined;
  const from = params.get('date_from') ?? '';
  const to = params.get('date_to') ?? '';
  const custom = Boolean(from || to);
  const kind = normalizePeriodKind(params.get('kind')) ?? 'latest';
  const requested = params.get('view');
  const events = requested === 'events' || eventKinds.includes(kind);
  const standalone =
    requested === 'compare' || requested === 'collections' || requested === 'trends';
  const view = standalone
    ? requested
    : custom
      ? 'timeline'
      : events
        ? 'events'
        : requested === 'topics'
          ? 'topics'
          : kind !== 'latest' || slug || requested === 'timeline'
            ? 'timeline'
            : 'discover';

  const discover = view === 'discover';
  const showPeriod = !standalone && (discover || view === 'topics' || Boolean(slug));
  const intelligence = useQuery({
    queryKey: ['explore', slug ?? 'latest'],
    queryFn: () => api.getExploreIntelligence({ topic_limit: 20, ...(slug && { period: slug }) }),
    enabled: showPeriod && !custom,
    retry: false,
  });
  const data = showPeriod && !custom ? intelligence.data : undefined;
  const selected = data?.selected_period ?? undefined;
  const calendarKind =
    kind === 'latest' || events ? (normalizePeriodKind(selected?.kind) ?? 'month') : kind;
  const eventPage =
    view === 'events' || Boolean(selected && slug && eventKinds.includes(selected.kind));
  const kinds = eventPage
    ? eventKinds
    : discover
      ? ['event']
      : view === 'timeline'
        ? [calendarKind]
        : [];
  const listings = useQueries({
    queries: kinds.map((kind) => ({
      queryKey: ['explore-periods', kind],
      queryFn: () => api.getExplorePeriods({ kind, limit: PERIOD_OPTION_FETCH_LIMIT }),
      staleTime: 300_000,
      retry: false,
    })),
  });
  const periods = uniquePeriodOptions(
    ...listings.map((list) => list.data?.periods),
    data?.period_options
  ).filter((p) => kinds.includes(p.kind));
  const browserProps = {
    periods,
    loading: listings.some((list) => list.isLoading),
    error: listings.some((list) => list.isError),
    retry: () => listings.filter((list) => list.isError).forEach((list) => void list.refetch()),
  };
  const missing = Boolean(slug && data && selected?.slug !== slug);
  const activeView = eventPage ? 'events' : view;
  return (
    <div className="min-w-0 space-y-5 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <h1 className="page-title">
          Explore<span className="sr-only"> the recording archive</span>
        </h1>
        <nav
          className="grid w-full grid-cols-12 gap-1 md:flex md:w-auto md:flex-wrap"
          aria-label="Explore archive"
        >
          {views.map(([id, label, to], i) => (
            <Link
              key={id}
              to={to}
              aria-current={activeView === id ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center justify-center text-center text-xs font-bold sm:text-sm md:px-3 ${i < 4 ? 'col-span-3' : 'col-span-4'} ${activeView === id ? 'bg-accent text-accent-contrast' : 'bg-surface-muted text-ink hover:text-accent'}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>
      {view === 'collections' && <ExploreCollections />}
      {view === 'compare' && <ExploreCompare />}
      {view === 'trends' && (
        <Suspense fallback={<AsyncStatus>Loading trends…</AsyncStatus>}>
          <ExploreTrends />
        </Suspense>
      )}
      {eventPage && (!slug || (selected && !missing)) && (
        <ExploreEvents {...browserProps} selected={selected} />
      )}
      {activeView === 'timeline' && (
        <ExploreTimeline
          {...browserProps}
          kind={calendarKind}
          selected={missing ? undefined : selected}
        />
      )}
      {showPeriod && !custom && intelligence.isLoading && (
        <AsyncStatus>Loading broadcasts…</AsyncStatus>
      )}
      {showPeriod && !custom && intelligence.isError && (
        <AsyncError onRetry={() => void intelligence.refetch()}>
          This selection could not be loaded.
        </AsyncError>
      )}
      {missing ? (
        <p role="alert">
          This period is unavailable.{' '}
          <Link to="/explore" className="action-link">
            Discover recent coverage
          </Link>
        </p>
      ) : custom && !standalone ? (
        <Edition
          key={params.toString()}
          discover={false}
          periods={[]}
          from={from}
          to={to}
          groupBy={params.get('granularity') === 'week' ? 'week' : 'month'}
        />
      ) : data && view === 'topics' ? (
        <ExploreTopics directory data={data} topics={uniqueTopics(data)} />
      ) : selected ? (
        <Edition
          key={selected.slug}
          data={data}
          discover={discover}
          periods={periods}
          from={selected.date_from}
          to={selected.date_to}
        />
      ) : (
        data && (
          <>
            <p role="status">No featured broadcasts available.</p>
            <FeaturedEvents periods={periods} />
          </>
        )
      )}
    </div>
  );
}
