import SubjectPanel from './SubjectPanel';
import { Link, useSearchParams } from 'react-router-dom';
import {
  changes,
  deepCuts,
  latest,
  months,
  previousMonth,
  rate,
  terms,
  trendHref,
  type Match,
} from '../../features/archive/exploreTrends';
import { topicHref } from '../../features/archive/exploreModel';
import {
  buildMonthRange,
  buildTimestampLink,
  formatDate,
  formatTimestamp,
} from '../../features/archive/format';

const monthFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' });
const label = (key: string) => monthFormat.format(new Date(key + '-01T00:00:00Z'));
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const show = (n: number) => (n > 0 && n < 0.1 ? '<0.1' : number.format(n));
const hours = months.reduce((sum, m) => sum + m.seconds, 0) / 3600;

function MomentLink({ pick, term }: { pick: Match; term: string }) {
  return (
    <Link
      className="group block min-w-0 bg-surface hover:bg-surface-muted"
      to={buildTimestampLink(pick.video, pick.ms)}
    >
      <div className="relative">
        <img
          className="aspect-video w-full object-cover"
          alt=""
          loading="lazy"
          width="480"
          height="270"
          src={`https://i.ytimg.com/vi/${pick.youtube}/hqdefault.jpg`}
        />
        <span className="absolute bottom-2 left-2 bg-black/90 px-2 py-1 font-mono text-sm text-white">
          Play {formatTimestamp(pick.ms)}
        </span>
      </div>
      <div className="space-y-1 p-3">
        <span className="archive-eyebrow">{formatDate(pick.date)}</span>
        <p className="font-bold leading-tight group-hover:text-accent">
          {pick.chapter || term + ' on stream'}
        </p>
        <p className="text-sm text-muted">
          {pick.density} of 10 minutes mention {term}
        </p>
      </div>
    </Link>
  );
}

export default function ExploreTrends() {
  const [params, setParams] = useSearchParams();
  const entity = params.get('entity');
  const lookup = (
    <form
      role="search"
      aria-label="Live subject coverage"
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const key = String(new FormData(event.currentTarget).get('entity') || '').trim();
        if (key) setParams({ view: 'trends', entity: key });
      }}
    >
      <label className="min-w-0 grow">
        <span className="mb-1 block text-sm font-semibold">
          Monthly coverage for any catalog subject
        </span>
        <input
          key={entity}
          className="form-control min-h-11 w-full"
          maxLength={120}
          required
          type="search"
          name="entity"
          placeholder="Name or alias"
          defaultValue={entity ?? ''}
        />
      </label>
      <button type="submit" className="btn-secondary min-h-11">
        Show coverage
      </button>
      <Link className="action-link inline-flex min-h-11 items-center" to="/explore?view=topics">
        Browse subjects
      </Link>
    </form>
  );
  if (entity)
    return (
      <div className="space-y-4">
        {lookup}
        <SubjectPanel key={entity} name={entity} trend />
        <Link className="action-link" to="/explore?view=trends">
          Back to transcript trends
        </Link>
      </div>
    );
  const current = months.find((m) => m.month === params.get('month')) ?? latest;
  const term = terms.find((t) => t.toLowerCase() === params.get('q')?.toLowerCase()) ?? 'Trump';
  const year = current.month.slice(0, 4);
  const monthNumber = Number(current.month.slice(5));
  const then = buildMonthRange(Number(year) - 1, monthNumber);
  const now = buildMonthRange(Number(year), monthNumber);
  const compare = new URLSearchParams({
    view: 'compare',
    q: term,
    then_from: then.date_from,
    then_to: then.date_to,
    now_from: now.date_from,
    now_to: now.date_to,
  });
  const selected = current.topics[term];
  const rows = changes(months, current, terms);
  const withinYear = months.filter((m) => m.month.startsWith(year));
  const max = Math.max(1, ...withinYear.map((m) => rate(m, term)));
  const cuts = deepCuts(months, term).filter(({ pick }) => pick.video !== selected?.video);
  return (
    <div className="space-y-6">
      {lookup}
      <section className="archive-section space-y-4" aria-labelledby="trend-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="archive-eyebrow">
              {Math.round(hours).toLocaleString()} recorded hours · through {label(latest.month)}
            </span>
            <h2 id="trend-title" className="page-title mt-1">
              Archive trends
            </h2>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:gap-3">
            <label className="min-w-0">
              <span className="meta-label">Term</span>
              <select
                className="form-control mt-1 block min-h-11 w-full max-sm:px-1 max-sm:text-sm"
                value={term}
                onChange={(e) =>
                  setParams(
                    { view: 'trends', q: e.target.value, month: current.month },
                    { flushSync: true }
                  )
                }
              >
                {terms.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              <span className="meta-label">Month</span>
              <select
                className="form-control mt-1 block min-h-11 w-full max-sm:px-1 max-sm:text-sm"
                value={current.month}
                onChange={(e) =>
                  setParams({ view: 'trends', q: term, month: e.target.value }, { flushSync: true })
                }
              >
                {months
                  .slice()
                  .reverse()
                  .map((m) => (
                    <option key={m.month} value={m.month}>
                      {label(m.month)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </div>
        <p className="text-sm text-muted">
          We count each minute with an exact transcript match once, even if both caption sources
          include it. Transcripts can miss or mishear words.
        </p>
        <div className="grid gap-5 border-t border-border pt-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <h3 className="text-xl font-bold">
              {term} in {year}
            </h3>
            <p className="text-sm text-muted">Matching minutes per 100 recorded hours</p>
            <div
              className="mt-3 grid grid-cols-6 gap-1 min-[540px]:grid-cols-12 md:grid-cols-6 lg:grid-cols-12"
              role="group"
              aria-label="Choose a month"
            >
              {withinYear.map((m) => {
                const active = m.month === current.month;
                const value = rate(m, term);
                return (
                  <Link
                    key={m.month}
                    to={trendHref(term, m.month)}
                    aria-current={active ? 'true' : undefined}
                    aria-label={`${label(m.month)}, ${show(value)} matching minutes per 100 hours`}
                    className={`flex min-h-28 flex-col items-center justify-end gap-1 border-b-2 pb-1 text-xs tabular-nums hover:bg-surface-muted ${active ? 'border-accent font-bold text-accent' : 'border-border'}`}
                  >
                    {value >= 100 ? Math.round(value) : show(value)}
                    <span
                      className={`w-2/3 ${active ? 'bg-accent' : 'bg-ink'}`}
                      style={{ height: (60 * value) / max }}
                    />
                    {shortMonth.format(new Date(m.month + '-01'))}
                  </Link>
                );
              })}
            </div>
            <p className="mt-4">
              <strong>{label(current.month)}</strong> · {(selected?.hits ?? 0).toLocaleString()}{' '}
              matching minutes in {show(current.seconds / 3600)} hours across {current.videos}{' '}
              {current.videos === 1 ? 'recording' : 'recordings'}.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4">
              <Link className="action-link inline-flex min-h-11 items-center" to={topicHref(term)}>
                Explore {term} →
              </Link>
              <Link
                className="action-link inline-flex min-h-11 items-center"
                to={`/explore?${compare}`}
              >
                Then &amp; now →
              </Link>
            </div>
          </div>
          <div className="min-w-0 border border-border">
            <h3 className="sr-only">Most concentrated discussion in {label(current.month)}</h3>
            {selected ? (
              <MomentLink pick={selected} term={term} />
            ) : (
              <p className="p-4" role="status">
                No indexed matches this month. Try another month or term.
              </p>
            )}
          </div>
        </div>
      </section>
      <section>
        <h2 className="text-xl font-bold">Deep cuts · {term}</h2>
        <p className="mb-3 text-sm text-muted">
          One pick per year, ranked by how many minutes mention {term} in a ten-minute block. Play
          from the first match.
        </p>
        <div className="grid grid-cols-1 gap-px border border-border bg-border min-[480px]:grid-cols-2 lg:grid-cols-4">
          {cuts.map(({ pick }) => (
            <MomentLink key={pick.video} pick={pick} term={term} />
          ))}
        </div>
      </section>
      <section className="archive-section">
        <h2 className="text-xl font-bold">What changed in {label(current.month)}?</h2>
        {rows.length ? (
          <>
            <p className="my-2 text-sm text-muted">
              Matching minutes per 100 recorded hours, ordered by size of change. A term resurfaces
              after at least three months without a match.
            </p>
            <div className="grid grid-cols-2 gap-2 py-2 text-xs font-bold uppercase">
              <span>Term</span>
              <span className="grid grid-cols-2 text-right">
                <span>{label(previousMonth(current.month))}</span>
                <span>{label(current.month)}</span>
              </span>
            </div>
            {rows.map(({ term: t, now, then, label: change }) => (
              <Link
                key={t}
                to={trendHref(t, current.month)}
                className="grid min-h-12 grid-cols-2 items-center gap-2 border-t border-border py-1 text-sm hover:bg-surface-muted"
              >
                <span className="flex flex-wrap items-center gap-x-3">
                  <strong className="text-accent">{t}</strong>
                  <span className="text-muted">{change}</span>
                </span>
                <span className="grid grid-cols-2 text-right tabular-nums">
                  <span>{show(then)}</span>
                  <strong>{show(now)}</strong>
                </span>
              </Link>
            ))}
          </>
        ) : (
          <p className="mt-2">No recordings indexed for the preceding month.</p>
        )}
      </section>
    </div>
  );
}
