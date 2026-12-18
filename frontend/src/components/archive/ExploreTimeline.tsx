import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  formatPeriodRange,
  PERIOD_KIND_TABS,
  type PeriodKind,
} from '../../features/archive/exploreModel';
import { formatCoverage, formatDate } from '../../features/archive/format';
import type { ArchivePeriodOption } from '../../types/api';
import { AsyncError, AsyncStatus } from '../async/AsyncFeedback';

type TimelineProps = {
  periods: ArchivePeriodOption[];
  kind: PeriodKind;
  selected?: ArchivePeriodOption;
  loading: boolean;
  error: boolean;
  retry: () => void;
};

const DATE_KINDS = ['month', 'week', 'holiday', 'anniversary', 'date'];
const PAGE_SIZE = 6;

function dateRangeLabel(from: string, to: string) {
  if (!from) return to ? `Through ${formatDate(to)}` : '';
  if (!to) return `From ${formatDate(from)}`;
  if (from === to) return formatDate(from);
  return `${formatDate(from)} – ${formatDate(to)}`;
}

function periodDateLabel(period: ArchivePeriodOption) {
  return period.recurring_month && period.recurring_day
    ? formatPeriodRange(period)
    : dateRangeLabel(period.date_from, period.date_to);
}

function CustomRange({ from, to, granularity }: { from: string; to: string; granularity: string }) {
  const navigate = useNavigate();
  const [rangeError, setRangeError] = useState(false);
  const range = dateRangeLabel(from, to);

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const dateFrom = String(fields.get('date_from') ?? '');
    const dateTo = String(fields.get('date_to') ?? '');
    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      setRangeError(true);
      return;
    }
    const query = new URLSearchParams({
      date_from: dateFrom,
      date_to: dateTo,
      granularity: fields.get('granularity') === 'week' ? 'week' : 'month',
    });
    void navigate(`/explore?${query}`);
  }

  return (
    <details className="border-t border-border">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent">
        Custom date range
        {range && <span className="ml-2 font-normal text-muted">{range}</span>}
      </summary>
      <form
        onSubmit={applyRange}
        onChange={() => setRangeError(false)}
        className="grid gap-2 pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        <label className="min-w-0 text-sm text-muted">
          From
          <input
            name="date_from"
            type="date"
            className="form-control mt-1 min-w-0"
            defaultValue={from}
            required
          />
        </label>
        <label className="min-w-0 text-sm text-muted">
          To
          <input
            name="date_to"
            type="date"
            className="form-control mt-1 min-w-0"
            defaultValue={to}
            required
          />
        </label>
        <label className="min-w-0 text-sm text-muted">
          Granularity
          <select
            name="granularity"
            className="form-control mt-1 min-w-0"
            defaultValue={granularity}
          >
            <option value="month">Month</option>
            <option value="week">Week</option>
          </select>
        </label>
        <button type="submit" className="btn-primary justify-self-start sm:self-end">
          Apply range
        </button>
        {rangeError && (
          <p role="alert" className="text-sm text-muted sm:col-span-full">
            Choose a start date on or before the end date.
          </p>
        )}
      </form>
    </details>
  );
}

function PeriodList({ periods, kind, selected, loading, error, retry }: TimelineProps) {
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = periods.filter((period) => {
    const searchable =
      `${period.label} ${period.slug} ${periodDateLabel(period)} ${period.date_from} ${period.date_to}`.toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
  const lastPage = Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  const first = currentPage * PAGE_SIZE;
  const visible = matches.slice(first, first + PAGE_SIZE);

  return (
    <div className="space-y-3">
      <label htmlFor={searchId} className="sr-only">
        Search periods
      </label>
      <input
        id={searchId}
        className="form-control max-w-sm"
        type="search"
        value={search}
        placeholder="Search periods"
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(0);
        }}
      />
      {error && (
        <AsyncError onRetry={retry} retryLabel="Retry periods">
          Couldn’t load periods.
        </AsyncError>
      )}
      {loading && <AsyncStatus>Loading periods…</AsyncStatus>}
      {!loading && !error && !matches.length && (
        <AsyncStatus>
          {search.trim() ? 'No matching periods.' : 'No periods available.'}
        </AsyncStatus>
      )}
      {visible.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {visible.map((period) => (
            <li key={period.slug}>
              <Link
                to={`/explore?${new URLSearchParams({ kind, period: period.slug })}`}
                aria-current={period.slug === selected?.slug ? 'true' : undefined}
                className="flex min-h-11 flex-col justify-center gap-1 px-2 py-2.5 hover:bg-surface-muted focus-visible:bg-surface-muted sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <span className="min-w-0 break-words text-sm font-semibold text-accent">
                  {period.label}
                </span>
                <span className="min-w-0 break-words text-xs text-muted sm:text-right">
                  {periodDateLabel(period)} ·{' '}
                  {formatCoverage(period.coverage) ?? 'Coverage unavailable'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {lastPage > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={currentPage === lastPage}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
          <p role="status" className="text-sm text-muted">
            {first + 1}–{first + visible.length} of {matches.length} periods
          </p>
        </div>
      )}
    </div>
  );
}

export default function ExploreTimeline(props: TimelineProps) {
  const headingId = useId();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const from = query.get('date_from') ?? '';
  const to = query.get('date_to') ?? '';
  const granularity = query.get('granularity') === 'week' ? 'week' : 'month';
  const hasCustomRange = Boolean(from || to);
  const { kind, selected } = props;
  const scope = `${kind}:${selected?.slug ?? ''}:${from}:${to}:${granularity}`;
  const list = <PeriodList key={kind} {...props} />;

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 space-y-3 border border-border bg-surface p-3 sm:p-4"
    >
      <h2 id={headingId} className="text-lg font-bold text-ink">
        Timeline
      </h2>
      <div role="group" aria-label="Browse by date" className="flex flex-wrap gap-1.5">
        {PERIOD_KIND_TABS.filter((tab) => DATE_KINDS.includes(tab.kind)).map((tab) => {
          const active = tab.kind === kind && !hasCustomRange;
          return (
            <button
              key={tab.kind}
              type="button"
              aria-pressed={active}
              className={active ? 'btn-primary px-3' : 'btn-secondary px-3'}
              onClick={() => void navigate(`/explore?kind=${tab.kind}`)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {selected && !hasCustomRange && (
        <p className="break-words text-sm text-muted">
          <strong className="text-ink">{selected.label}</strong> · {periodDateLabel(selected)}
        </p>
      )}
      <CustomRange key={`range:${scope}`} from={from} to={to} granularity={granularity} />
      {selected || hasCustomRange ? (
        <details key={`periods:${scope}`} className="border-t border-border">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent">
            Browse periods
          </summary>
          {list}
        </details>
      ) : (
        list
      )}
    </section>
  );
}
