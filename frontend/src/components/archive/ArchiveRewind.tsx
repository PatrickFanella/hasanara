import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../services';
import { formatDate, formatVideoTitle } from '../../features/archive/format';
import { isPlayable } from '../../features/archive/exploreMoments';

export default function ArchiveRewind() {
  const today = new Date();
  const dates = [1, 2, 3]
    .map(
      (offset) =>
        new Date(Date.UTC(today.getFullYear() - offset, today.getMonth(), today.getDate()))
    )
    .filter((date) => date.getUTCMonth() === today.getMonth())
    .map((date) => date.toISOString().slice(0, 10));
  const results = useQueries({
    queries: dates.map((date) => ({
      queryKey: ['explore-rewind', date],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.listStreamLibrary(
          { date_from: date, date_to: date, date_field: 'broadcast_date', limit: 4 },
          signal
        ),
      retry: false,
      staleTime: 3600000,
    })),
  });
  const videos = results.flatMap(
    ({ data }, i) =>
      data?.items
        .filter((video) => video.broadcast_date === dates[i] && isPlayable(video))
        .slice(0, 1) ?? []
  );
  if (!videos.length) return null;
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">On this day</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {videos.map((video) => (
          <Link key={video.id} to={`/v/${video.id}`} className="group block min-w-0">
            <img
              width="480"
              height="270"
              loading="lazy"
              alt=""
              className="mb-3 aspect-video w-full object-cover"
              src={`https://i.ytimg.com/vi/${video.youtube_id}/hqdefault.jpg`}
            />
            <span className="archive-eyebrow">{formatDate(video.broadcast_date)}</span>
            <h3 className="mt-1 line-clamp-2 font-semibold group-hover:text-accent">
              {formatVideoTitle(video.title, video.broadcast_date)}
            </h3>
          </Link>
        ))}
      </div>
    </section>
  );
}
