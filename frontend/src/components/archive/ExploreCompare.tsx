import { useId, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { selectMoments } from '../../features/archive/exploreMoments';
import {
  buildTimestampLink,
  formatTimestamp,
  formatVideoTitle,
  videoDate,
} from '../../features/archive/format';
import { serializeFilters } from '../../features/search/filters';
import { plainTextFromSnippet } from '../../features/search/moments';
import { api } from '../../services';
import type { EpisodeSearchGroup } from '../../types/api';
import { AsyncError, AsyncStatus } from '../async/AsyncFeedback';

const periods = [
  { key: 'then', label: 'Then', from: '2020-10-20', to: '2020-11-17' },
  { key: 'now', label: 'Now', from: '2024-10-22', to: '2024-11-19' },
] as const;
const sampleLimit = 4;
const searchLimit = 50;
const maxSubjectLength = 500;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isDateRange(from: string, to: string) {
  return isDate(from) && isDate(to) && from <= to;
}

function selectExcerpts(groups: EpisodeSearchGroup[]) {
  const candidates = groups.flatMap(({ video, moments }) =>
    moments
      .filter((m) => !m.title_match)
      .map((m) => ({
        video,
        start_ms: m.start_ms,
        end_ms: m.end_ms,
        snippet: plainTextFromSnippet(m.snippet, m.highlights),
      }))
  );
  const seen = new Set<string>();
  return selectMoments(candidates, [], [], candidates.length)
    .filter(({ video }) => {
      if (seen.has(video.youtube_id)) return false;
      seen.add(video.youtube_id);
      return true;
    })
    .slice(0, sampleLimit);
}

type ComparePeriod = {
  key: (typeof periods)[number]['key'];
  label: string;
  from: string;
  to: string;
};

function CompareResults({ period, subject }: { period: ComparePeriod; subject: string }) {
  const { label, from, to } = period;
  const id = useId();
  const validRange = isDateRange(from, to);
  const validSubject = subject.length > 0 && subject.length <= maxSubjectLength;
  const searchFilters = { date_from: from, date_to: to, match_mode: 'topic' } as const;
  const search = useQuery({
    queryKey: ['explore-compare', subject, from, to],
    queryFn: ({ signal }) =>
      api.searchGrouped(subject, { ...searchFilters, limit: searchLimit }, signal),
    enabled: validRange && validSubject,
    retry: false,
    staleTime: 60_000,
  });
  const excerpts = selectExcerpts(search.data?.groups ?? []);
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3 bg-surface p-4 sm:p-5">
      <div>
        <h3 id={id} className="text-xl font-bold">
          {label}
        </h3>
        {validRange && (
          <p className="mt-1 text-sm text-subtle">
            {dateFormat.formatRange(new Date(from), new Date(to))}
          </p>
        )}
      </div>
      {!validRange ? (
        <AsyncStatus>
          Enter a valid range with the start date on or before the end date.
        </AsyncStatus>
      ) : !validSubject ? (
        <AsyncStatus>Enter a subject to find excerpts.</AsyncStatus>
      ) : search.isError ? (
        <AsyncError onRetry={() => void search.refetch()} retryLabel={`Retry ${label}`}>
          This period could not be loaded.
        </AsyncError>
      ) : search.isPending ? (
        <AsyncStatus>Finding excerpts…</AsyncStatus>
      ) : excerpts.length ? (
        <ul className="divide-y divide-border">
          {excerpts.map(({ video, snippet: quote, start_ms: startMs }) => {
            const title = formatVideoTitle(video.title, videoDate(video));
            return (
              <li key={video.id} className="min-w-0 py-3 first:pt-0">
                <blockquote className="font-serif text-lg leading-snug break-words text-ink">
                  “{quote}”
                </blockquote>
                <Link
                  to={buildTimestampLink(video.id, startMs)}
                  className="metadata-link mt-1 inline-flex min-h-11 max-w-full items-baseline gap-2 py-2 text-sm font-semibold"
                >
                  <span className="font-mono">{formatTimestamp(startMs)}</span>
                  <span className="min-w-0 break-words">{title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <AsyncStatus>No playable transcript excerpts in this sample.</AsyncStatus>
      )}
      {validRange && validSubject && (
        <Link
          to={`/search?${serializeFilters({ q: subject, ...searchFilters })}`}
          className="action-link inline-flex min-h-11 items-center text-sm"
          aria-label={`Search more from this period (${label})`}
        >
          Search more from this period
        </Link>
      )}
    </section>
  );
}

export default function ExploreCompare() {
  const [params, setParams] = useSearchParams();
  const [formError, setFormError] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const headingId = useId();
  const subject = (params.get('q') ?? 'electoral college').trim();
  const ranges = periods.map(({ key, label, from, to }) => ({
    key,
    label,
    from: params.get(`${key}_from`) ?? from,
    to: params.get(`${key}_to`) ?? to,
  }));
  const selection = new URLSearchParams({ view: 'compare', q: subject });
  for (const { key, from, to } of ranges) {
    selection.set(`${key}_from`, from);
    selection.set(`${key}_to`, to);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextSubject = String(form.get('q')).trim();
    if (!nextSubject || nextSubject.length > maxSubjectLength) {
      setFormError(`Enter a subject of 1 to ${maxSubjectLength} characters.`);
      return;
    }
    const next = new URLSearchParams({ view: 'compare', q: nextSubject });
    for (const { key, label } of periods) {
      const from = String(form.get(`${key}_from`));
      const to = String(form.get(`${key}_to`));
      if (!isDateRange(from, to)) {
        setFormError(
          `Check the dates for ${label}. The start date must be on or before the end date.`
        );
        return;
      }
      next.set(`${key}_from`, from);
      next.set(`${key}_to`, to);
    }
    setFormError('');
    setShareStatus('');
    if (next.toString() !== params.toString()) setParams(next);
  }

  async function copyLink() {
    try {
      const url = new URL(window.location.href);
      url.search = selection.toString();
      url.hash = '';
      await navigator.clipboard.writeText(url.href);
      setShareStatus('Comparison link copied.');
    } catch {
      setShareStatus('Copy failed. Use the address bar to share this comparison.');
    }
  }

  return (
    <section aria-labelledby={headingId} className="archive-section space-y-4">
      <div>
        <h2 id={headingId} className="page-title">
          Then &amp; now
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          Compare the same subject across two broadcast date ranges. Each side shows up to{' '}
          {sampleLimit} recordings from the first {searchLimit} search matches.
        </p>
      </div>
      <form onSubmit={submit} onChange={() => setFormError('')} className="space-y-3">
        <div key={selection.toString()} className="space-y-3">
          <label className="block max-w-lg">
            <span className="meta-label">Subject</span>
            <input
              type="search"
              name="q"
              defaultValue={subject}
              required
              maxLength={maxSubjectLength}
              className="form-control mt-1 min-h-11 w-full"
            />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            {ranges.map(({ key, label, from, to }) => (
              <fieldset key={key} className="min-w-0 rounded-sm border border-border px-3 pb-3">
                <legend className="px-1 text-sm font-bold">{label}</legend>
                <div className="grid gap-2 min-[400px]:grid-cols-2">
                  {[
                    { name: 'from', text: 'From', date: from },
                    { name: 'to', text: 'To', date: to },
                  ].map(({ name, text, date }) => (
                    <label key={name} className="min-w-0">
                      <span className="meta-label">{text}</span>
                      <input
                        type="date"
                        name={`${key}_${name}`}
                        defaultValue={isDate(date) ? date : ''}
                        required
                        className="form-control mt-1 min-h-11 w-full min-w-0"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </div>
        {formError && (
          <p role="alert" className="text-sm text-ink">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="submit" className="btn min-h-11">
            Compare
          </button>
          <button
            type="button"
            onClick={() => void copyLink()}
            className="action-link min-h-11 text-sm"
          >
            Copy comparison link
          </button>
          <span role="status" className="text-sm text-muted">
            {shareStatus}
          </span>
        </div>
      </form>
      <div className="grid gap-px overflow-hidden rounded-sm border border-border bg-border md:grid-cols-2">
        {ranges.map((period) => (
          <CompareResults key={period.key} period={period} subject={subject} />
        ))}
      </div>
    </section>
  );
}
