import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { http } from '../../services/api';
import type { ArchiveLabelAssignmentResponse } from '../../types/api';
import {
  entityEndpoint as endpoint,
  getEntityPage,
  type EntityAlias as Alias,
  type EntityDetail as Detail,
  type EntityHistoryEntry as HistoryEntry,
} from '../../features/admin/editorialApi';

const kinds = [
  'topic',
  'person',
  'category',
  'series',
  'event',
  'game',
  'org',
  'meme',
  'place',
  'issue',
];
const statuses = ['candidate', 'review', 'published', 'hidden', 'rejected'];
const pageSize = 25;

type Save = (operation: () => Promise<Detail>, success: string) => Promise<void>;

async function describeError(error: unknown): Promise<string> {
  if (error instanceof Error && 'response' in error && error.response instanceof Response) {
    try {
      const body = await error.response.clone().json();
      if (typeof body.message === 'string') return body.message;
      if (typeof body.detail === 'string') return body.detail;
      if (typeof body.error?.message === 'string') return body.error.message;
    } catch {
      return 'The archive API could not save the change.';
    }
  }
  return 'The archive API could not save the change.';
}

function Pager({
  page,
  hasNext,
  onPage,
}: {
  page: number;
  hasNext: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <button
        className="btn-secondary"
        type="button"
        onClick={() => onPage(page - 1)}
        disabled={page === 0}
      >
        Previous
      </button>
      <span>Page {page + 1}</span>
      <button
        className="btn-secondary"
        type="button"
        onClick={() => onPage(page + 1)}
        disabled={!hasNext}
      >
        Next
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

function EntityPicker({
  label,
  selected,
  onSelect,
  exclude,
  kind,
  published = false,
}: {
  label: string;
  selected: string;
  onSelect: (id: string) => void;
  exclude: string;
  kind?: string;
  published?: boolean;
}) {
  const [term, setTerm] = useState('');
  const search = useQuery({
    queryKey: ['archive-entity-picker', term, kind, published],
    enabled: Boolean(term.trim()),
    queryFn: ({ signal }) =>
      getEntityPage(
        { q: term, limit: '15', ...(kind && { kind }), ...(published && { status: 'published' }) },
        signal
      ),
  });
  const current = useQuery({
    queryKey: ['archive-entity', selected],
    enabled: Boolean(selected),
    queryFn: ({ signal }) => http.get(`${endpoint}/${selected}`, { signal }).json<Detail>(),
  });
  const choices =
    search.data?.items.filter((entity) => entity.id !== exclude && entity.status !== 'merged') ??
    [];
  return (
    <div className="space-y-2">
      <Field label={label}>
        <input
          className="form-control"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      </Field>
      {selected && (
        <div className="flex items-center gap-2 text-sm">
          <span>{current.data?.label ?? selected}</span>
          <button className="btn-secondary" type="button" onClick={() => onSelect('')}>
            Clear selection
          </button>
        </div>
      )}
      {term.trim() && (
        <div className="flex flex-wrap gap-2" aria-live="polite">
          {choices.map((entity) => (
            <button
              key={entity.id}
              type="button"
              className="btn-secondary"
              onClick={() => {
                onSelect(entity.id);
                setTerm('');
              }}
            >
              {entity.label} · {entity.kind}
            </button>
          ))}
          {search.isError && <span>Could not search entities.</span>}
          {search.isSuccess && choices.length === 0 && <span>No eligible entities match.</span>}
          {search.data?.has_more && <span>Refine the search to see more matches.</span>}
        </div>
      )}
    </div>
  );
}

function CreateEntity({ save, busy }: { save: Save; busy: boolean }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('topic');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(async () => {
      const created = await http
        .post(endpoint, { json: { label: name.trim(), kind } })
        .json<Detail>();
      setName('');
      return created;
    }, 'Entity created in review.');
  }
  return (
    <form className="surface-card space-y-3" onSubmit={submit}>
      <h2 className="text-lg font-semibold">Create entity</h2>
      <Field label="New entity name">
        <input
          required
          maxLength={200}
          className="form-control"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="New entity kind">
        <select
          className="form-control"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          {kinds.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </Field>
      <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>
        Create entity
      </button>
    </form>
  );
}

function EntityFields({
  entity,
  save,
  busy,
  reason,
}: {
  entity: Detail;
  save: Save;
  busy: boolean;
  reason: string | null;
}) {
  const [name, setName] = useState(entity.label);
  const [description, setDescription] = useState(entity.description ?? '');
  const [parent, setParent] = useState(entity.parent_id ?? '');
  const [status, setStatus] = useState(entity.status);
  const [target, setTarget] = useState('');
  const path = `${endpoint}/${entity.id}`;
  return (
    <>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(
            () =>
              http
                .patch(path, {
                  json: {
                    label: name.trim(),
                    description: description.trim() || null,
                    parent_id: parent || null,
                    status,
                    reason,
                  },
                })
                .json<Detail>(),
            'Entity updated.'
          );
        }}
      >
        <Field label="Entity name">
          <input
            required
            maxLength={200}
            className="form-control"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Description">
          <textarea
            rows={3}
            maxLength={2000}
            className="form-control"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label="Publication status">
          <select
            className="form-control"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {statuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
        <EntityPicker
          label="Find parent entity"
          selected={parent}
          onSelect={setParent}
          exclude={entity.id}
        />
        <button className="btn-primary" type="submit" disabled={busy || !name.trim()}>
          Save entity
        </button>
      </form>
      {entity.status === 'published' && !entity.publication_approved && (
        <button
          className="btn-secondary"
          type="button"
          disabled={busy}
          onClick={() =>
            void save(
              () =>
                http.patch(path, { json: { approve_publication: true, reason } }).json<Detail>(),
              'Publication approved.'
            )
          }
        >
          Approve publication
        </button>
      )}
      <details className="space-y-3 border-t border-border pt-3">
        <summary className="cursor-pointer font-semibold">Merge duplicate</summary>
        <p className="text-sm text-muted">
          Choose the published entity that should keep the name, aliases, and evidence.
        </p>
        <EntityPicker
          label="Find canonical merge target"
          selected={target}
          onSelect={setTarget}
          exclude={entity.id}
          kind={entity.kind}
          published
        />
        <button
          className="btn-secondary"
          type="button"
          disabled={busy || !target}
          onClick={() =>
            void save(
              () =>
                http.post(`${path}/merge`, { json: { target_id: target, reason } }).json<Detail>(),
              'Entities merged.'
            )
          }
        >
          Merge into selected entity
        </button>
      </details>
    </>
  );
}

function EntityAliases({
  entity,
  save,
  busy,
  reason,
}: {
  entity: Detail;
  save: Save;
  busy: boolean;
  reason: string | null;
}) {
  const [alias, setAlias] = useState<Alias>({ alias: '', status: 'active', is_ambiguous: false });
  return (
    <section className="space-y-3 border-t border-border pt-3">
      <h3 className="font-semibold">Aliases</h3>
      {entity.aliases.length > 0 && (
        <ul className="space-y-1">
          {entity.aliases.map((item) => (
            <li key={item.alias} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {item.alias} ·{' '}
                {item.status === 'inactive'
                  ? 'inactive'
                  : item.is_ambiguous
                    ? 'ambiguous'
                    : 'exact'}
              </span>
              <button className="btn-secondary" type="button" onClick={() => setAlias(item)}>
                Edit alias
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save(
            () =>
              http
                .put(`${endpoint}/${entity.id}/aliases`, { json: { ...alias, reason } })
                .json<Detail>(),
            'Alias saved.'
          );
        }}
      >
        <Field label="Alias text">
          <input
            required
            maxLength={200}
            className="form-control"
            value={alias.alias}
            onChange={(event) => setAlias({ ...alias, alias: event.target.value })}
          />
        </Field>
        <Field label="Match type">
          <select
            className="form-control"
            value={
              alias.status === 'inactive' ? 'inactive' : alias.is_ambiguous ? 'ambiguous' : 'exact'
            }
            onChange={(event) =>
              setAlias({
                ...alias,
                status: event.target.value === 'inactive' ? 'inactive' : 'active',
                is_ambiguous: event.target.value === 'ambiguous',
              })
            }
          >
            <option value="exact">Exact</option>
            <option value="ambiguous">Ambiguous</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
        <button className="btn-secondary" disabled={busy || !alias.alias.trim()}>
          Save alias
        </button>
      </form>
    </section>
  );
}

function EntityEvidence({
  entity,
  save,
  busy,
  reason,
}: {
  entity: Detail;
  save: Save;
  busy: boolean;
  reason: string | null;
}) {
  const [page, setPage] = useState(0);
  const [tier, setTier] = useState('silver');
  const [video, setVideo] = useState('');
  const [seconds, setSeconds] = useState('');
  const [personRole, setPersonRole] = useState('subject');
  const path = `${endpoint}/${entity.id}/assignments`;
  const assignments = useQuery({
    queryKey: ['archive-entity-assignments', entity.id, page],
    queryFn: ({ signal }) =>
      http
        .get(`admin/archive/labels/${entity.id}/assignments`, {
          searchParams: { limit: String(pageSize + 1), offset: String(page * pageSize) },
          signal,
        })
        .json<{ items: ArchiveLabelAssignmentResponse[] }>(),
  });
  const items = assignments.data?.items ?? [];
  return (
    <section className="space-y-3 border-t border-border pt-3">
      <h3 className="font-semibold">Evidence</h3>
      {entity.status !== 'merged' && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save(
              () =>
                http
                  .post(path, {
                    json: {
                      video_id: video.trim(),
                      start_ms: Math.round(Number(seconds) * 1000),
                      reason,
                      ...(entity.kind === 'person' && { person_role: personRole }),
                    },
                  })
                  .json<Detail>(),
              'Transcript cue attached for review.'
            );
          }}
        >
          <Field label="VOD ID">
            <input
              required
              className="form-control"
              value={video}
              onChange={(event) => setVideo(event.target.value)}
            />
          </Field>
          <Field label="Timestamp (seconds)">
            <input
              required
              min="0"
              step="any"
              max="2147483.647"
              type="number"
              className="form-control"
              value={seconds}
              onChange={(event) => setSeconds(event.target.value)}
            />
          </Field>
          {entity.kind === 'person' && (
            <Field label="Person role">
              <select
                className="form-control"
                value={personRole}
                onChange={(event) => setPersonRole(event.target.value)}
              >
                {['subject', 'mentioned', 'guest', 'caller', 'host'].map((role) => (
                  <option key={role}>{role}</option>
                ))}
              </select>
            </Field>
          )}
          <button className="btn-secondary" disabled={busy}>
            Attach transcript cue
          </button>
        </form>
      )}
      {assignments.isLoading && <p role="status">Loading evidence…</p>}
      {assignments.isError && <p role="alert">Could not load evidence.</p>}
      {assignments.isSuccess && items.length === 0 && (
        <p className="text-sm text-muted">No assignments on this page.</p>
      )}
      {items.length > 0 && (
        <Field label="Promotion tier">
          <select
            className="form-control"
            value={tier}
            onChange={(event) => setTier(event.target.value)}
          >
            <option value="silver">Silver</option>
            <option value="gold">Gold</option>
          </select>
        </Field>
      )}
      <ul className="space-y-3">
        {items.slice(0, pageSize).map((item) => (
          <li key={item.id} className="border-b border-border pb-3 text-sm">
            <Link
              className="font-semibold underline"
              to={`/v/${item.video_id}?t=${Math.floor((item.start_ms ?? 0) / 1000)}`}
            >
              {item.unit_type} · {Math.floor((item.start_ms ?? 0) / 1000)}s
            </Link>
            <p>
              {item.status} · {item.publish_tier}
            </p>
            {item.evidence.slice(0, 3).map((evidence, i) => (
              <blockquote key={i} className="my-1 border-l border-border pl-2">
                {String(evidence.text ?? evidence.snippet ?? evidence.excerpt ?? '')}
              </blockquote>
            ))}
            {entity.status !== 'merged' && (
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn-secondary"
                  type="button"
                  disabled={
                    busy ||
                    !item.evidence_count ||
                    !item.evidence.length ||
                    ['hidden', 'rejected'].includes(entity.status)
                  }
                  onClick={() =>
                    void save(
                      () =>
                        http
                          .post(`${path}/${item.id}/promote`, { json: { tier, reason } })
                          .json<Detail>(),
                      'Evidence promoted.'
                    )
                  }
                >
                  Promote with evidence
                </button>
                {(['hide', 'reject'] as const).map((action) => (
                  <button
                    key={action}
                    className="btn-secondary"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void save(
                        () =>
                          http
                            .post(`${path}/${item.id}/moderate`, { json: { action, reason } })
                            .json<Detail>(),
                        action === 'hide' ? 'Evidence hidden.' : 'Evidence rejected.'
                      )
                    }
                  >
                    {action === 'hide' ? 'Hide evidence' : 'Reject evidence'}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {(page > 0 || items.length > pageSize) && (
        <Pager page={page} hasNext={items.length > pageSize} onPage={setPage} />
      )}
    </section>
  );
}

function hasUndo(history: HistoryEntry[]) {
  const reversed = new Set(history.map(({ new_value }) => new_value.undo_id));
  return history.some(
    ({ action, id }) =>
      [
        'editorial_update',
        'editorial_alias',
        'editorial_merge',
        'editorial_attach',
        'editorial_promote',
        'editorial_moderate',
      ].includes(action) && !reversed.has(String(id))
  );
}

export default function CanonicalEntityEditor() {
  const client = useQueryClient();
  const [id, setId] = useState('');
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const entities = useQuery({
    queryKey: ['archive-entity-list', query, kind, status, page],
    queryFn: ({ signal }) =>
      getEntityPage(
        {
          q: query,
          limit: String(pageSize),
          offset: String(page * pageSize),
          ...(kind && { kind }),
          ...(status && { status }),
        },
        signal
      ),
  });
  const entity = useQuery({
    queryKey: ['archive-entity', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) => http.get(`${endpoint}/${id}`, { signal }).json<Detail>(),
  });
  useEffect(() => {
    if (!id && entities.data?.items[0]) setId(entities.data.items[0].id);
  }, [entities.data, id]);
  const detail = entity.data;
  const auditReason = reason.trim() || null;

  const save: Save = async (operation, success) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await operation();
      client.setQueryData(['archive-entity', updated.id], updated);
      setId(updated.id);
      setNotice(success);
      setReason('');
      await Promise.all([
        client.invalidateQueries({ queryKey: ['archive-entity-list'] }),
        client.invalidateQueries({ queryKey: ['archive-entity-picker'] }),
        client.invalidateQueries({ queryKey: ['archive-entity-assignments'] }),
      ]);
    } catch (err) {
      setError(await describeError(err));
    } finally {
      setBusy(false);
    }
  };

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const video = String(data.get('video') ?? '').trim();
    if (!video) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await http
        .post(`admin/archive/labels/extract-video/${encodeURIComponent(video)}`, {
          searchParams: { extraction_tier: String(data.get('tier')) },
        })
        .json();
      await client.invalidateQueries({ queryKey: ['archive-entity-list'] });
      setNotice('Extraction requested.');
    } catch (err) {
      setError(await describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Archive entities</h1>
      {notice && (
        <p role="status" className="surface-card">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="surface-card">
          {error}
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,24rem)_1fr]">
        <div className="space-y-4">
          <CreateEntity save={save} busy={busy} />
          <section className="surface-card space-y-3">
            <h2 className="text-lg font-semibold">Entity queue</h2>
            <Field label="Search names and aliases">
              <input
                type="search"
                className="form-control"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Filter kind">
                <select
                  className="form-control"
                  value={kind}
                  onChange={(event) => {
                    setKind(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All</option>
                  {kinds.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
              <Field label="Filter status">
                <select
                  className="form-control"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All</option>
                  {[...statuses, 'merged'].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
            </div>
            {entities.isLoading && <p role="status">Loading entities…</p>}
            {entities.isError && <p role="alert">Could not load entities.</p>}
            {entities.isSuccess && entities.data.items.length === 0 && (
              <p className="text-sm text-muted">No entities match.</p>
            )}
            <ul className="max-h-[32rem] space-y-1 overflow-y-auto">
              {entities.data?.items.map((item) => (
                <li key={item.id}>
                  <button
                    className="w-full rounded border border-border px-3 py-2 text-left text-sm aria-pressed:border-primary"
                    aria-pressed={id === item.id}
                    type="button"
                    onClick={() => {
                      setId(item.id);
                      setReason('');
                    }}
                  >
                    <strong>{item.label}</strong>
                    <span className="block text-muted">
                      {item.kind} · {item.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Pager page={page} hasNext={entities.data?.has_more ?? false} onPage={setPage} />
          </section>
          <details className="surface-card space-y-2">
            <summary className="cursor-pointer font-semibold">Extract labels from a VOD</summary>
            <form className="space-y-2" onSubmit={(event) => void extract(event)}>
              <Field label="Extraction VOD ID">
                <input required name="video" className="form-control" />
              </Field>
              <Field label="Extraction tier">
                <select name="tier" className="form-control">
                  <option>cheap</option>
                  <option>balanced</option>
                  <option>premium</option>
                </select>
              </Field>
              <button className="btn-secondary" disabled={busy}>
                Extract labels
              </button>
            </form>
          </details>
        </div>
        <section className="surface-card min-w-0 space-y-4">
          {entity.isLoading && <p role="status">Loading selected entity…</p>}
          {entity.isError && <p role="alert">Could not load the selected entity.</p>}
          {detail && (
            <>
              <div>
                <h2 className="text-xl font-semibold">{detail.label}</h2>
                <p className="text-sm text-muted">
                  {detail.kind} · {detail.slug} · {detail.status}
                </p>
              </div>
              <Field label="Reason for change">
                <input
                  className="form-control"
                  maxLength={1000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
              {detail.canonical_id ? (
                <p className="text-sm">
                  This entity was merged.{' '}
                  <button
                    className="underline"
                    type="button"
                    onClick={() => setId(detail.canonical_id ?? '')}
                  >
                    Open canonical entity
                  </button>
                </p>
              ) : (
                <>
                  <EntityFields
                    key={`${id}-${detail.slug}-${detail.parent_id}-${detail.status}-${detail.description}`}
                    entity={detail}
                    save={save}
                    busy={busy}
                    reason={auditReason}
                  />
                  <EntityAliases
                    key={id}
                    entity={detail}
                    save={save}
                    busy={busy}
                    reason={auditReason}
                  />
                </>
              )}
              <EntityEvidence
                key={id}
                entity={detail}
                save={save}
                busy={busy}
                reason={auditReason}
              />
              <section className="space-y-3 border-t border-border pt-3">
                <h3 className="font-semibold">History</h3>
                {hasUndo(detail.history) && (
                  <button
                    className="btn-secondary"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void save(
                        () =>
                          http
                            .post(`${endpoint}/${id}/undo`, { json: { reason: auditReason } })
                            .json<Detail>(),
                        'Editorial change undone.'
                      )
                    }
                  >
                    Undo latest editorial change
                  </button>
                )}
                <ul className="space-y-2 text-sm">
                  {detail.history.map((entry) => (
                    <li key={entry.id}>
                      <details>
                        <summary className="cursor-pointer">
                          {entry.action.replace(/^editorial_/, '').replaceAll('_', ' ')} ·{' '}
                          {new Date(entry.created_at).toLocaleString()}
                          {entry.reason ? ` · ${entry.reason}` : ''}
                        </summary>
                        <p>Editor {entry.user_id ?? 'unavailable'}</p>
                        <pre className="overflow-auto whitespace-pre-wrap">
                          {JSON.stringify(
                            { before: entry.old_value, after: entry.new_value },
                            null,
                            2
                          )}
                        </pre>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
          {!id && (
            <p className="text-sm text-muted">Select or create an entity to start reviewing.</p>
          )}
        </section>
      </div>
    </div>
  );
}
