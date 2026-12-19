import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../../services/api';
import { formatTimestamp } from '../../features/archive/format';
import type { components } from '../../types/generated/api';
import { parseStartTime } from '../../features/admin/startTime';

type Item = components['schemas']['StreamStartItem'];
type ItemPage = components['schemas']['StreamStartPage'];
type Status = Item['status'];

const PAGE_SIZE = 25;
const STATUSES: Array<{ value: Status; label: string; help: string }> = [
  {
    value: 'review',
    label: 'Needs review',
    help: 'A greeting was found, but not clearly enough to use. These recordings show everything until you set a start.',
  },
  {
    value: 'auto',
    label: 'Found',
    help: 'The greeting was clear, so the text before it is folded.',
  },
  { value: 'manual', label: 'Set by hand', help: 'Detection never changes these.' },
  { value: 'none', label: 'Not found', help: 'No greeting was found, so nothing is folded.' },
];

function StartRow({ item, onSaved }: { item: Item; onSaved: (message: string) => void }) {
  const known = item.content_start_ms ?? item.suggested_ms ?? null;
  const [value, setValue] = useState(known == null ? '' : formatTimestamp(known));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const title = item.title || item.youtube_id;
  const url = `admin/transcripts/stream-starts/${item.video_id}`;

  async function run(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    setError('');
    try {
      await action();
      onSaved(message);
    } catch {
      setError('The start time could not be saved. Check that it is inside the recording.');
      setSaving(false);
    }
  }

  function save(startMs: number | null) {
    if (startMs == null) {
      setError('Enter a time such as 8:29 or 0:08:29.');
      return;
    }
    void run(
      () => http.put(url, { json: { start_ms: startMs } }).json(),
      startMs ? `Start set to ${formatTimestamp(startMs)}: ${title}` : `No pre-show: ${title}`
    );
  }

  return (
    <li className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-medium text-ink">{title}</h3>
        <span className="text-sm text-muted">{item.broadcast_date}</span>
      </div>
      <p className="mt-2 line-clamp-3 text-sm text-muted">
        {known != null && (
          <Link
            className="mr-2 font-mono text-primary hover:underline"
            to={`/v/${item.video_id}?t=${Math.floor(known / 1000)}`}
          >
            {formatTimestamp(known)}
          </Link>
        )}
        {item.opening || 'No transcript text here.'}
      </p>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          save(parseStartTime(value));
        }}
      >
        <input
          className="form-control w-32 font-mono"
          aria-label={`Start time for ${title}`}
          placeholder="0:08:29"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <button className="btn-primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Use this start'}
        </button>
        <button className="btn-secondary" type="button" disabled={saving} onClick={() => save(0)}>
          No pre-show
        </button>
        {item.status === 'manual' && (
          <button
            className="btn-secondary"
            type="button"
            disabled={saving}
            onClick={() => void run(() => http.delete(url).json(), `Detected again: ${title}`)}
          >
            Detect again
          </button>
        )}
      </form>
      {error && (
        <p className="mt-2 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

export default function AdminStreamStarts() {
  const [status, setStatus] = useState<Status>('review');
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<ItemPage | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const searchParams = { status, q: query, limit: String(PAGE_SIZE), offset: String(offset) };
      setPage(await http.get('admin/transcripts/stream-starts', { searchParams }).json<ItemPage>());
    } catch {
      setError('The recordings could not be loaded. Try again.');
    }
  }, [offset, query, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const current = STATUSES.find((option) => option.value === status)!;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Stream starts</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Text before the start is folded under “Pre-show” and left out of search, topics and
          chapters. Nothing is deleted.
        </p>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <div className="view-switch" role="group" aria-label="Recordings to show">
          {STATUSES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={status === option.value}
              className={status === option.value ? 'view-switch-active' : ''}
              onClick={() => {
                setStatus(option.value);
                setOffset(0);
              }}
            >
              {option.label} {page ? (page.counts[option.value] ?? 0).toLocaleString() : ''}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setOffset(0);
            setQuery(draft.trim());
          }}
        >
          <input
            className="form-control"
            type="search"
            aria-label="Search by title or YouTube ID"
            placeholder="Title or YouTube ID"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button className="btn-secondary" type="submit">
            Search
          </button>
        </form>
      </div>
      <p className="text-sm text-muted">{current.help}</p>
      {notice && (
        <p className="text-sm text-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      {!page && !error && (
        <p className="text-sm text-muted" role="status">
          Loading…
        </p>
      )}
      {page && page.items.length === 0 && <p className="text-muted">No recordings here.</p>}
      <ul className="space-y-3">
        {page?.items.map((item) => (
          <StartRow
            key={`${item.video_id}:${item.status}:${item.content_start_ms}`}
            item={item}
            onSaved={(message) => {
              setNotice(message);
              void load();
            }}
          />
        ))}
      </ul>
      {page && page.total > PAGE_SIZE && (
        <nav className="flex items-center gap-3" aria-label="Pages">
          <button
            className="btn-secondary"
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
          >
            Previous
          </button>
          <span className="text-sm text-muted">
            {offset + 1}–{Math.min(offset + PAGE_SIZE, page.total)} of {page.total.toLocaleString()}
          </span>
          <button
            className="btn-secondary"
            type="button"
            disabled={offset + PAGE_SIZE >= page.total}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
