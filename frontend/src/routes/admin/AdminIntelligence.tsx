import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { http } from '../../services/api';

type Report = {
  status: string;
  reason: string | null;
  jobs: Record<string, number>;
  usage: {
    attempts_24h: number;
    recorded_cost_usd_24h: number;
    reserved_cost_usd_24h: number;
    recent_finished: number;
    recent_failures: number;
  };
  daily_limit: number;
  attempt_limit: number;
  latest_success: string | null;
  recordings: number;
  chaptered: number;
  review: number;
};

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
