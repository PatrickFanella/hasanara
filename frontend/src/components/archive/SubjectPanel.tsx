import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { http } from '../../services/api';
import { topicHref, topicKindLabel } from '../../features/archive/exploreModel';
import { buildTimestampLink, formatDate, formatTimestamp } from '../../features/archive/format';
import type { components } from '../../types/generated/api';

type Subject = components['schemas']['Subject'];
type Connection = components['schemas']['Connection'];
type Month = components['schemas']['Coverage'];
type SubjectPage = components['schemas']['SubjectPage'];
type Role = components['schemas']['Recording']['role'];
const roles: Record<Role, string> = {
  appearance: 'Appearances',
  subject: 'Discussions',
  mention: 'Mentions',
};

const subjectLink = ({ slug, label }: Subject) =>
  topicHref(label) + '?entity=' + encodeURIComponent(slug);
const size = 6;
const percent = (m: Month) => (100 * m.matched) / m.recordings;

function MonthlyChart({
  months,
  selected,
  year,
  setYear,
  onSelect,
}: {
  months: Month[];
  selected: string;
  year: string;
  setYear: (value: string) => void;
  onSelect: (month: string) => void;
}) {
  const years = [...new Set(months.map((m) => m.month.slice(0, 4)))].reverse();
  const current = selected.slice(0, 4) || year || years[0];
  const rows = months.filter((m) => m.month.startsWith(current));
  const max = Math.max(1, ...rows.map(percent));
  if (!rows.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">Share of transcribed broadcasts</h3>
        <select
          className="form-control min-h-11"
          aria-label="Coverage year"
          value={current}
          onChange={(e) => {
            setYear(e.target.value);
            if (selected) onSelect('');
          }}
        >
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-6 gap-1 md:grid-cols-12">
        {rows.map((m) => {
          const title = new Date(m.month + '-01T00:00:00Z').toLocaleDateString('en-US', {
            month: 'short',
            timeZone: 'UTC',
          });
          return (
            <button
              type="button"
              key={m.month}
              aria-label={
                title + ' ' + current + ', ' + m.matched + ' of ' + m.recordings + ' broadcasts'
              }
              aria-pressed={selected === m.month}
              className="flex min-h-28 flex-col justify-end gap-1 border border-transparent p-1 font-mono text-xs hover:border-accent aria-pressed:border-accent"
              onClick={() => onSelect(selected === m.month ? '' : m.month)}
            >
              <span>{Math.round(percent(m))}%</span>
              <span className="flex h-14 w-full items-end bg-surface-muted">
                <span
                  className="w-full bg-accent"
                  style={{ height: (100 * percent(m)) / max + '%' }}
                />
              </span>
              <span>{title}</span>
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted">
        Each broadcast counts once. Select a completed month to see its recordings. Coverage depends
        on available transcripts and tagging.
      </p>
    </div>
  );
}

export default function SubjectPanel({ name, trend = false }: { name: string; trend?: boolean }) {
  const [params, setParams] = useSearchParams();
  const [year, setYear] = useState('');
  const [offset, setOffset] = useState(0);
  const role = params.get('role') || '';
  const month = params.get('coverage') || '';
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setOffset(0);
    setParams(next, { preventScrollReset: true });
  }
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['subject', name, role, month, offset],
    queryFn: async ({ signal }) => {
      const searchParams = new URLSearchParams({ limit: String(size), offset: String(offset) });
      // Related subjects are loaded independently below. Older deployments ignore this
      // parameter and return them inline, which remains a supported fallback.
      searchParams.set('include_related', 'false');
      if (role) searchParams.set('role', role);
      if (month) searchParams.set('month', month);
      const result = await http.get('archive/entities/' + encodeURIComponent(name), {
        signal,
        searchParams,
        throwHttpErrors: false,
        retry: 0,
      });
      if (result.status === 404) return null;
      if (!result.ok) throw new Error('Subject unavailable');
      return result.json<SubjectPage>();
    },
    retry: false,
  });
  const subjectSlug = data?.slug;
  const shouldLoadRelated = Boolean(subjectSlug) && offset === 0 && !role && !month;
  const inlineRelated = data?.related ?? [];
  const {
    data: related = [],
    isError: relatedIsError,
    refetch: refetchRelated,
  } = useQuery({
    queryKey: ['subject-related', subjectSlug],
    enabled: shouldLoadRelated && inlineRelated.length === 0,
    queryFn: async ({ signal }) => {
      if (!subjectSlug) return [];
      const result = await http.get(
        'archive/entities/' + encodeURIComponent(subjectSlug) + '/related',
        {
          signal,
          throwHttpErrors: false,
          retry: 0,
        }
      );
      // An older API with no inline matches also has no separate endpoint.
      if (result.status === 404) return [];
      if (!result.ok) throw new Error('Related subjects unavailable');
      return result.json<Connection[]>();
    },
    retry: false,
  });
  if (isPending)
    return (
      <p role="status" className="text-sm text-muted">
        Looking up archive subjects…
      </p>
    );
  if (isError)
    return (
      <p role="alert">
        Subject details unavailable.{' '}
        <button className="action-link" onClick={() => void refetch()}>
          Retry
        </button>
      </p>
    );
  if (!data?.slug)
    return trend ? (
      <p role="status">
        No published subject found.{' '}
        <Link className="action-link" to="/explore?view=topics">
          Browse the directory
        </Link>
      </p>
    ) : null;
  const active = data.months.find((m) => m.month === month);
  const links = [...(data.parent ? [data.parent] : []), ...data.children];
  const relatedSubjects = inlineRelated.length > 0 ? inlineRelated : related;
  const target = new URLSearchParams({ view: 'trends', entity: data.slug });
  if (role) target.set('role', role);
  return (
    <section className="archive-section space-y-4" aria-label="Catalog evidence">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="archive-eyebrow">{topicKindLabel(data.kind)} · Archive catalog</span>
          <h2 className="text-xl font-bold">{data.label}</h2>
        </div>
        <Link className="action-link" to={trend ? subjectLink(data) : '/explore?' + target}>
          {trend ? 'View subject' : 'View monthly coverage'} →
        </Link>
      </div>
      {data.description && <p className="max-w-prose text-muted">{data.description}</p>}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {links.map((item) => (
            <Link className="action-link" key={item.slug} to={subjectLink(item)}>
              {item === data.parent ? 'Part of ' : 'Includes '}
              {item.label}
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {(['', ...Object.keys(roles)] as (Role | '')[]).map((value) =>
          !value || data.roles[value] ? (
            <button
              key={value}
              className="btn-secondary min-h-11 aria-pressed:border-accent aria-pressed:text-accent"
              aria-pressed={role === value}
              onClick={() => update('role', value)}
            >
              {value ? roles[value] + ' · ' + data.roles[value] : 'All recordings'}
            </button>
          ) : null
        )}
      </div>
      {trend && (
        <MonthlyChart
          months={data.months}
          selected={month}
          year={year}
          setYear={setYear}
          onSelect={(value) => update('coverage', value)}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">
          {active
            ? active.matched + ' of ' + active.recordings + ' broadcasts in ' + month
            : data.total === 1
              ? '1 matching recording'
              : data.total + ' matching recordings'}
        </h3>
        {month && (
          <button className="action-link min-h-11" onClick={() => update('coverage', '')}>
            Clear month
          </button>
        )}
      </div>
      <ol className="divide-y divide-border">
        {data.items.map((item) => (
          <li key={item.video_id}>
            <Link
              className="group block space-y-1 py-3"
              to={buildTimestampLink(item.video_id, item.start_ms ?? 0)}
            >
              <div className="flex flex-wrap gap-x-3 font-mono text-xs text-subtle">
                <span>{formatDate(item.broadcast_date)}</span>
                <span>{item.role === 'subject' ? 'discussion' : item.role}</span>
                <span className="text-accent">
                  {item.start_ms == null
                    ? 'Full recording'
                    : 'Play ' + formatTimestamp(item.start_ms)}
                </span>
              </div>
              <p className="font-semibold group-hover:text-accent">{item.chapter || item.title}</p>
              {item.snippet && <p className="line-clamp-2 text-sm text-muted">{item.snippet}</p>}
            </Link>
          </li>
        ))}
      </ol>
      {(offset > 0 || data.total > size) && (
        <div className="flex items-center gap-3">
          <button
            className="btn-secondary"
            disabled={!offset}
            onClick={() => setOffset(offset - size)}
          >
            Previous
          </button>
          <span className="text-sm">
            {offset + 1}–{Math.min(offset + size, data.total)} of {data.total}
          </span>
          <button
            className="btn-secondary"
            disabled={offset + size >= data.total}
            onClick={() => setOffset(offset + size)}
          >
            Next
          </button>
        </div>
      )}
      {shouldLoadRelated && relatedSubjects.length > 0 && (
        <div>
          <h3 className="font-semibold">In the same ten minutes</h3>
          <div className="flex flex-wrap gap-x-4">
            {relatedSubjects.map((item) => (
              <Link
                key={item.slug}
                className="action-link inline-flex min-h-11 items-center text-sm"
                to={subjectLink(item)}
              >
                {item.label} · {item.recordings}{' '}
                {item.recordings === 1 ? 'broadcast' : 'broadcasts'}
              </Link>
            ))}
          </div>
        </div>
      )}
      {shouldLoadRelated && relatedIsError && relatedSubjects.length === 0 && (
        <p className="text-sm text-muted">
          Related subjects are unavailable.{' '}
          <button className="action-link" onClick={() => void refetchRelated()}>
            Retry
          </button>
        </p>
      )}
    </section>
  );
}
