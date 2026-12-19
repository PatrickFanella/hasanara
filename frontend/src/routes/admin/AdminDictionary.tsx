import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { HTTPError } from 'ky';
import { Link } from 'react-router-dom';
import { http } from '../../services/api';
import { formatTimestamp } from '../../features/archive/format';
import type { components } from '../../types/generated/api';

type Entry = components['schemas']['DictionaryEntry'];
type EntryList = components['schemas']['DictionaryList'];
type EntryInput = components['schemas']['DictionaryInput'];
type Preview = components['schemas']['DictionaryPreview'];
type Applied = components['schemas']['DictionaryApplied'];

const BASE = 'admin/transcripts/dictionary';
const EMPTY = { id: '', term: '', heard: '', case_sensitive: false, note: '', active: true };

async function errorMessage(error: unknown, fallback: string) {
  if (!(error instanceof HTTPError)) return fallback;
  const body = (await error.response.json().catch(() => null)) as { message?: string } | null;
  return body?.message || fallback;
}

export default function AdminDictionary() {
  const [list, setList] = useState<EntryList | null>(null);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setList(await http.get(BASE).json<EntryList>());
    } catch {
      setError('The dictionary could not be loaded. Try again.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const payload: EntryInput = {
    term: form.term.trim(),
    heard: form.heard
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    case_sensitive: form.case_sensitive,
    note: form.note.trim() || null,
    active: form.active,
  };

  function change(values: Partial<typeof EMPTY>) {
    setForm((current) => ({ ...current, ...values }));
    setPreview(null);
  }

  async function run(name: string, fallback: string, action: () => Promise<void>) {
    setBusy(name);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (caught) {
      setError(await errorMessage(caught, fallback));
    } finally {
      setBusy('');
    }
  }

  /** The server corrects a batch of recordings per call; repeat until none are left. */
  async function applyAll() {
    let changed = 0;
    for (;;) {
      const result = await http.post(`${BASE}/apply`, { timeout: 120_000 }).json<Applied>();
      changed += result.changed;
      if (!result.remaining || !result.changed) break;
      setNotice(
        `Correcting transcripts… ${changed.toLocaleString()} lines done, ${result.remaining.toLocaleString()} left. Keep this page open.`
      );
    }
    await load();
    return changed;
  }

  function save(event: FormEvent) {
    event.preventDefault();
    void run('save', 'The entry could not be saved.', async () => {
      if (form.id) await http.put(`${BASE}/${form.id}`, { json: payload }).json();
      else await http.post(BASE, { json: payload }).json();
      const term = payload.term;
      setForm(EMPTY);
      setPreview(null);
      const changed = await applyAll();
      setNotice(`“${term}” saved. ${changed.toLocaleString()} transcript lines updated.`);
    });
  }

  function remove(entry: Entry) {
    if (!window.confirm(`Delete “${entry.term}” and put back the original text?`)) return;
    void run('delete', 'The entry could not be deleted.', async () => {
      await http.delete(`${BASE}/${entry.id}`);
      if (form.id === entry.id) setForm(EMPTY);
      const changed = await applyAll();
      setNotice(`“${entry.term}” deleted. ${changed.toLocaleString()} transcript lines put back.`);
    });
  }

  const needle = filter.trim().toLowerCase();
  const shown = (list?.items ?? []).filter((entry) =>
    [entry.term, ...(entry.heard ?? [])].some((value) => value.toLowerCase().includes(needle))
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Dictionary</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Names and words the transcripts often get wrong. Corrections apply to every recording, old
          and new. Pausing or deleting an entry puts the original text back.
        </p>
      </header>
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
      <div className="grid gap-6 lg:grid-cols-2">
        <form className="surface-card space-y-4 self-start" onSubmit={save}>
          <h2 className="text-lg font-semibold text-ink">
            {form.id ? 'Edit entry' : 'Add an entry'}
          </h2>
          <label className="block text-sm font-medium text-ink">
            Correct spelling
            <input
              className="form-control mt-1"
              required
              maxLength={200}
              placeholder="Abdul El-Sayed"
              value={form.term}
              onChange={(event) => change({ term: event.target.value })}
            />
          </label>
          <div>
            <label className="block text-sm font-medium text-ink" htmlFor="dictionary-heard">
              Wrong versions, one per line
            </label>
            <textarea
              id="dictionary-heard"
              className="form-control mt-1 min-h-28"
              aria-describedby="dictionary-heard-help"
              placeholder={'Abdul Elsa Ed\nAbdul El Said'}
              value={form.heard}
              onChange={(event) => change({ heard: event.target.value })}
            />
            <p id="dictionary-heard-help" className="mt-1 text-sm text-muted">
              Whole words only. If a wrong version is also a real word, include the words around it.
            </p>
          </div>
          <label className="block text-sm font-medium text-ink">
            Note (optional)
            <input
              className="form-control mt-1"
              maxLength={1000}
              value={form.note}
              onChange={(event) => change({ note: event.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.case_sensitive}
              onChange={(event) => change({ case_sensitive: event.target.checked })}
            />
            Match capital letters exactly
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) => change({ active: event.target.checked })}
            />
            Use this entry
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-secondary"
              type="button"
              disabled={Boolean(busy) || !payload.term || !payload.heard?.length}
              onClick={() =>
                void run('preview', 'The preview could not be loaded.', async () => {
                  setPreview(
                    await http
                      .post(`${BASE}/preview`, { json: payload, timeout: 60_000 })
                      .json<Preview>()
                  );
                })
              }
            >
              {busy === 'preview' ? 'Checking…' : 'Preview changes'}
            </button>
            <button className="btn-primary" type="submit" disabled={Boolean(busy) || !payload.term}>
              {busy === 'save' ? 'Saving…' : 'Save and correct'}
            </button>
            {form.id && (
              <button
                className="btn-secondary"
                type="button"
                onClick={() => {
                  setForm(EMPTY);
                  setPreview(null);
                }}
              >
                Cancel
              </button>
            )}
          </div>
          {preview && (
            <section className="border-t border-border pt-4" aria-label="Preview">
              <p className="text-sm font-medium text-ink" role="status">
                {preview.segments.toLocaleString()} lines in {preview.recordings.toLocaleString()}{' '}
                recordings would change.
              </p>
              <ul className="mt-3 space-y-3 text-sm">
                {preview.samples.map((sample) => (
                  <li key={`${sample.video_id}:${sample.start_ms}:${sample.before}`}>
                    <Link
                      className="font-mono text-primary hover:underline"
                      to={`/v/${sample.video_id}?t=${Math.floor(sample.start_ms / 1000)}`}
                      target="_blank"
                    >
                      {formatTimestamp(sample.start_ms)}
                    </Link>
                    <p className="text-muted">
                      <del>{sample.before}</del>
                    </p>
                    <p className="text-ink">{sample.after}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </form>
        <section className="space-y-3" aria-label="Entries">
          <div className="flex flex-wrap items-center gap-3">
            <input
              className="form-control max-w-xs"
              type="search"
              aria-label="Filter entries"
              placeholder="Filter entries"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            {list && (
              <span className="text-sm text-muted">
                {list.items.length.toLocaleString()} entries ·{' '}
                {list.corrected_segments.toLocaleString()} lines corrected
              </span>
            )}
          </div>
          {!list && !error && (
            <p className="text-sm text-muted" role="status">
              Loading…
            </p>
          )}
          {list && shown.length === 0 && <p className="text-muted">No entries here.</p>}
          <ul className="space-y-2">
            {shown.map((entry) => (
              <li key={entry.id} className="rounded-lg border border-border bg-surface p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto font-medium text-ink">
                    {entry.term}
                    {!entry.active && <span className="ml-2 text-sm text-muted">Paused</span>}
                  </span>
                  <button
                    className="btn-secondary"
                    type="button"
                    aria-label={`Edit ${entry.term}`}
                    disabled={Boolean(busy)}
                    onClick={() => {
                      setPreview(null);
                      setForm({
                        id: entry.id,
                        term: entry.term,
                        heard: (entry.heard ?? []).join('\n'),
                        case_sensitive: entry.case_sensitive ?? false,
                        note: entry.note ?? '',
                        active: entry.active ?? true,
                      });
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn-secondary"
                    type="button"
                    aria-label={`Delete ${entry.term}`}
                    disabled={Boolean(busy)}
                    onClick={() => remove(entry)}
                  >
                    Delete
                  </button>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {entry.heard?.length
                    ? `Corrects: ${entry.heard.join(', ')}`
                    : 'No wrong versions yet'}
                </p>
                {entry.note && <p className="mt-1 text-sm text-muted">{entry.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
