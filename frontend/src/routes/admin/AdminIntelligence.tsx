import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { http } from '../../services/api';
import type { components } from '../../types/generated/api';

type FreeProvider = {
  route: string;
  provider: string;
  model: string;
  status: string;
  reason: string | null;
  available_at: string | null;
  unit: string;
  limit: number;
  used: number;
  recordings?: number;
  completed: number;
  failed: number;
  avg_seconds: number | null;
};

type FreeInference = {
  enabled: boolean;
  active_route: string | null;
  providers: FreeProvider[];
  estimated_savings_usd: number | null;
  reviews?: Array<{
    video_id: string;
    title: string;
    route: string;
    entities: Array<{ label: string; kind: string }>;
    aliases: Array<{ label: string; canonical: string }>;
    flagged_chapters: number[];
  }>;
  failures: Array<{ video_id: string; reason: string; route: string }>;
};

type Report = Omit<components['schemas']['Health'], 'usage'> & {
  usage: {
    attempts_24h: number;
    recorded_cost_usd_24h: number;
    reserved_cost_usd_24h: number;
    recent_finished: number;
    recent_failures: number;
  };
  free_inference?: FreeInference;
};

function displayReason(reason: string) {
  return reason.replaceAll('_', ' ');
}

function ProviderCard({
  provider,
  activeRoute,
}: {
  provider: FreeProvider;
  activeRoute: string | null;
}) {
  const remaining = Math.max(0, provider.limit - provider.used);
  const usedPercentage = provider.limit ? Math.min(100, (provider.used / provider.limit) * 100) : 0;
  const hasFailure = provider.failed > 0;
  const state = provider.status.replaceAll('_', ' ');

  return (
    <article className="rounded-lg border border-border p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{provider.route}</h3>
          <p className="text-sm text-muted">
            {provider.provider} · {provider.model}
          </p>
        </div>
        <span
          className={
            provider.status === 'ready' ? 'text-success text-sm capitalize' : 'text-sm capitalize'
          }
        >
          {activeRoute === provider.route ? 'Last used · ' : ''}
          {state}
        </span>
      </div>
      <div>
        <div className="mb-1 flex justify-between gap-3 text-sm">
          <span>{provider.unit} used or reserved today</span>
          <span>
            {provider.used.toLocaleString()} / {provider.limit.toLocaleString()}
          </span>
        </div>
        <div
          aria-label={`${provider.route} daily capacity`}
          aria-valuemax={provider.limit}
          aria-valuemin={0}
          aria-valuenow={Math.min(provider.used, provider.limit)}
          className="h-2 overflow-hidden rounded bg-secondary"
          role="progressbar"
        >
          <div
            className={hasFailure ? 'h-full bg-warning' : 'h-full bg-primary'}
            style={{ width: `${usedPercentage}%` }}
          />
        </div>
        <p className="mt-1 text-sm text-muted">
          {remaining.toLocaleString()} available before the next reset
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-muted">Completed</dt>
          <dd className="font-semibold">{provider.completed.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-muted">Failed</dt>
          <dd className={hasFailure ? 'font-semibold text-warning' : 'font-semibold'}>
            {provider.failed.toLocaleString()}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Average</dt>
          <dd className="font-semibold">
            {provider.avg_seconds === null ? '—' : `${Math.round(provider.avg_seconds)}s`}
          </dd>
        </div>
      </dl>
      <p className="text-sm text-muted">
        {provider.recordings ?? 0} recordings enriched ·{' '}
        {provider.completed + provider.failed
          ? Math.round((100 * provider.completed) / (provider.completed + provider.failed)) +
            '% of requests passed validation'
          : 'No requests'}{' '}
        in the last 24 hours
      </p>
      {provider.reason && (
        <p className="text-sm text-muted">
          {displayReason(provider.reason)}
          {provider.available_at &&
            ` · available ${new Date(provider.available_at).toLocaleString()}`}
        </p>
      )}
    </article>
  );
}

export default function AdminIntelligence() {
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'archive-health'],
    queryFn: async ({ signal }) => {
      const response = await http.get('admin/archive/intelligence', {
        signal,
        throwHttpErrors: false,
        retry: 0,
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Cannot load archive health');
      return response.json<Report>();
    },
    retry: false,
  });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Archive health</h1>
        <button className="btn-secondary" disabled={isFetching} onClick={() => void refetch()}>
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {isError && <p role="alert">Archive health could not be loaded.</p>}
      {data === null && (
        <p role="status">
          This server does not yet report archive health. The review tools below are still
          available.
        </p>
      )}
      {data?.usage && (
        <>
          <section className="surface-card space-y-3">
            <h2 className="text-xl font-bold">Enrichment queue · {data.status}</h2>
            {data.reason && (
              <p className="alert-warning">
                {data.reason === 'credit_exhausted'
                  ? 'Provider credits exhausted. Check the provider balance before resuming enrichment.'
                  : data.reason.replaceAll('_', ' ')}
              </p>
            )}
            <p className="text-sm text-muted">
              Last successful extraction ·{' '}
              {data.latest_success
                ? new Date(data.latest_success).toLocaleString()
                : 'No completed runs'}
            </p>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {Object.entries(data.jobs)
                .sort()
                .map(([state, count]) => (
                  <div key={state}>
                    <dt className="text-sm capitalize">{state}</dt>
                    <dd className="text-2xl font-bold">{count.toLocaleString()}</dd>
                  </div>
                ))}
            </dl>
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="surface-card space-y-2">
              <h2 className="text-lg font-semibold">Usage in the last 24 hours</h2>
              <p>
                ${data.usage.recorded_cost_usd_24h.toFixed(3)} recorded · $
                {data.usage.reserved_cost_usd_24h.toFixed(3)} reserved · $
                {data.daily_limit.toFixed(2)} limit
              </p>
              <p>
                {data.usage.attempts_24h} of {data.attempt_limit} attempts
              </p>
              <p className="text-sm text-muted">
                {data.usage.recent_failures} failures in the last {data.usage.recent_finished}{' '}
                evaluated runs
              </p>
            </section>
            <section className="surface-card space-y-2">
              <h2 className="text-lg font-semibold">Catalog coverage</h2>
              <p>
                {data.chaptered.toLocaleString()} of {data.recordings.toLocaleString()} recordings
                have published chapters.
              </p>
              <p>{data.review.toLocaleString()} candidate or review labels</p>
            </section>
          </div>
          {data.free_inference && (
            <section className="surface-card space-y-4" aria-labelledby="free-inference-heading">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="free-inference-heading" className="text-lg font-semibold">
                    Free inference
                  </h2>
                  <p className="text-sm text-muted">
                    Daily capacity resets at midnight UTC. Cloudflare models share one allowance.
                  </p>
                </div>
                <p
                  className={
                    data.free_inference.enabled ? 'text-success text-sm' : 'text-sm text-muted'
                  }
                >
                  {data.free_inference.enabled ? 'Enabled' : 'Disabled'}
                  {data.free_inference.active_route &&
                    ` · last used · ${data.free_inference.active_route}`}
                </p>
              </div>
              {data.free_inference.estimated_savings_usd !== null && (
                <p className="text-sm">
                  Estimated paid inference avoided in 24 hours · $
                  {data.free_inference.estimated_savings_usd.toFixed(2)}
                </p>
              )}
              {data.free_inference.providers.length > 0 ? (
                <div className="grid gap-3 lg:grid-cols-2">
                  {data.free_inference.providers.map((provider) => (
                    <ProviderCard
                      key={provider.route}
                      provider={provider}
                      activeRoute={data.free_inference?.active_route ?? null}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted">No free inference providers are configured.</p>
              )}
              {!!data.free_inference.reviews?.length && (
                <div className="space-y-2">
                  <h3 className="font-semibold">Suggested edits</h3>
                  <p className="text-sm text-muted">
                    Check these suggestions against the recording before editing labels or chapters.
                  </p>
                  {data.free_inference.reviews.map((review) => (
                    <details
                      className="rounded border border-border p-3 text-sm"
                      key={review.video_id}
                    >
                      <summary className="cursor-pointer font-medium">{review.title}</summary>
                      <div className="mt-2 space-y-1">
                        {!!review.flagged_chapters.length && (
                          <p>
                            Check chapter evidence ·{' '}
                            {review.flagged_chapters.map((i) => i + 1).join(', ')}
                          </p>
                        )}
                        {review.aliases.map((a) => (
                          <p key={a.label}>
                            Possible alias · {a.label} → {a.canonical}
                          </p>
                        ))}
                        {!!review.entities.length && (
                          <p>
                            Entities ·{' '}
                            {review.entities.map((e) => e.label + ' (' + e.kind + ')').join(', ')}
                          </p>
                        )}
                        <p className="text-muted">
                          Suggested by {review.route} ·{' '}
                          <Link className="action-link" to={'/v/' + review.video_id}>
                            Open recording
                          </Link>
                        </p>
                      </div>
                    </details>
                  ))}
                </div>
              )}
              {data.free_inference.failures.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-semibold">Recent free inference failures</h3>
                  <ul className="space-y-1 text-sm" aria-label="Recent free inference failures">
                    {data.free_inference.failures.map((failure, index) => (
                      <li key={`${failure.route}-${failure.video_id}-${index}`}>
                        <span className="font-medium">{failure.route}</span> · {failure.reason} ·{' '}
                        <Link className="action-link" to={`/v/${failure.video_id}`}>
                          Recording {failure.video_id}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-4">
        <Link className="action-link" to="/admin/labels">
          Review labels and evidence →
        </Link>
        <Link className="action-link" to="/admin/chapters">
          Review chapters →
        </Link>
        <Link className="action-link" to="/admin/metadata">
          Edit appearances and tags →
        </Link>
        <Link className="action-link" to="/admin/periods">
          Manage periods →
        </Link>
      </div>
    </div>
  );
}
