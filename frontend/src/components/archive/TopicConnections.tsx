import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PERIOD_OPTION_FETCH_LIMIT, topicHref } from '../../features/archive/exploreModel';
import { buildTimestampLink, formatDate, formatTimestamp } from '../../features/archive/format';
import { api } from '../../services';
import type { MentionMapResponse, SearchMoment, VideoInfo } from '../../types/api';

const genericTerms = new Set([
  'actually',
  'basically',
  'going',
  'gonna',
  'kind',
  'know',
  'like',
  'literally',
  'mark',
  'mean',
  'people',
  'really',
  'right',
  'something',
  'stuff',
  'thing',
  'things',
  'think',
  'time',
  'want',
  'whatever',
  'yeah',
]);

type CitedMention = SearchMoment & {
  broadcast_date?: string | null;
  video?: VideoInfo | null;
};

function spokenEvidence(map: MentionMapResponse | null) {
  const byRecording = new Map<
    string,
    { date?: string | null; moment: SearchMoment; video?: VideoInfo | null }
  >();
  function add(moment: CitedMention, video = moment.video) {
    if (moment.title_match || byRecording.has(moment.video_id)) return;
    const date =
      video?.broadcast_date_source === 'upload_date'
        ? null
        : (video?.broadcast_date ?? moment.broadcast_date);
    byRecording.set(moment.video_id, { date, moment, video });
  }
  for (const { video, moments } of map?.top_episodes ?? []) {
    const spoken = moments.find((moment) => !moment.title_match);
    if (spoken) add(spoken, video);
  }
  for (const mention of [map?.first_mention, map?.latest_mention]) {
    if (mention) add(mention);
  }
  return [...byRecording.values()];
}

function SubjectLinks({ heading, labels }: { heading: string; labels: string[] }) {
  if (!labels.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">{heading}</h3>
      <ul className="flex flex-wrap gap-2">
        {labels.map((label) => (
          <li key={label} className="min-w-0">
            <Link
              to={topicHref(label)}
              className="inline-flex min-h-11 max-w-full items-center border border-border bg-surface px-3 py-1 text-sm font-semibold wrap-anywhere hover:border-accent hover:text-accent"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function TopicConnections({
  topic,
  mentionMap,
}: {
  topic: string;
  mentionMap: MentionMapResponse | null;
}) {
  const evidence = spokenEvidence(mentionMap);
  const seen = new Set([topic.trim().toLowerCase()]);
  function uniqueLabels(labels: string[]) {
    return labels
      .map((label) => label.trim())
      .filter((label) => {
        const key = label.toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  const people = uniqueLabels(
    evidence.flatMap(({ video }) => video?.people?.map((person) => person.display_name) ?? [])
  );
  const tags = uniqueLabels(
    evidence.flatMap(({ video }) => video?.tags?.map((tag) => tag.label) ?? [])
  );
  const related = uniqueLabels(
    (mentionMap?.related_topics ?? []).filter((term) => {
      const key = term.trim().toLowerCase();
      return (
        /^[\p{L}\p{N}][\p{L}\p{N} .’'-]*$/u.test(key) &&
        /\p{L}/u.test(key) &&
        !genericTerms.has(key)
      );
    })
  );
  const dated = evidence.filter(({ date }) => date && /^\d{4}-\d{2}-\d{2}$/.test(date));
  const periods = useQuery({
    queryKey: ['explore-periods', 'event'],
    queryFn: () => api.getExplorePeriods({ kind: 'event', limit: PERIOD_OPTION_FETCH_LIMIT }),
    enabled: dated.length > 0,
    retry: false,
  });
  const concurrent = (periods.data?.periods ?? [])
    .flatMap((period) => {
      if (period.kind !== 'event') return [];
      const match = dated.find(
        ({ date }) => date && period.date_from <= date && date <= period.date_to
      );
      return match ? [{ period, ...match }] : [];
    })
    .slice(0, 4);

  return (
    <section className="surface-card space-y-4" aria-label="Explore connections">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">Explore connections</h2>
        <Link className="btn-secondary" to={`/explore?view=compare&q=${encodeURIComponent(topic)}`}>
          Compare this topic
        </Link>
      </div>
      <SubjectLinks heading="Related topics" labels={related} />
      {(people.length > 0 || tags.length > 0) && (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-sm text-muted">
            People and tags assigned to recordings with these mentions.
          </p>
          <SubjectLinks heading="People" labels={people} />
          <SubjectLinks heading="Tags" labels={tags} />
        </div>
      )}
      {concurrent.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="text-sm font-semibold text-ink">Concurrent event coverage</h3>
          <p className="text-sm text-muted">These topic mentions aired during the event dates.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {concurrent.map(({ period, date, moment }) => (
              <li key={period.slug} className="min-w-0 border border-border p-3">
                <Link
                  className="action-link font-semibold wrap-anywhere"
                  to={`/explore?${new URLSearchParams({ kind: 'event', period: period.slug })}`}
                >
                  {period.label}
                </Link>
                <div className="mt-1 text-sm text-muted">
                  <Link
                    className="action-link"
                    to={buildTimestampLink(moment.video_id, moment.start_ms, moment.source)}
                  >
                    Topic mention on {formatDate(date)} at {formatTimestamp(moment.start_ms)}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
