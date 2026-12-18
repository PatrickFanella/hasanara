-- psql -XAtq -v ON_ERROR_STOP=1 -f scripts/explore-index.sql > data/explore.json
-- Include only public recordings and completed calendar months. The browser
-- never has to page through transcripts or contact the database.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '90s';
WITH terms(slug, term) AS (VALUES
  ('biden','Biden'), ('dsa','DSA'), ('epstein','Epstein'), ('gaza','Gaza'),
  ('housing','Housing'), ('israel','Israel'), ('labor','Labor'),
  ('new-york','New York'), ('rent','Rent'), ('trump','Trump'),
  ('will-neff','Will Neff'), ('drop-site-news','Drop Site News')
), recordings AS MATERIALIZED (
  SELECT v.id, v.broadcast_date, to_char(v.broadcast_date,'YYYY-MM') AS month,
         v.duration_seconds
  FROM videos v
  WHERE v.broadcast_kind <> 'no_stream' AND v.youtube_id <> '' AND v.duration_seconds > 0
    AND v.broadcast_date < date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
    AND (EXISTS (SELECT FROM segments s WHERE s.video_id = v.id)
         OR EXISTS (SELECT FROM youtube_transcripts y WHERE y.video_id = v.id))
), coverage AS (
  SELECT month, sum(duration_seconds) AS seconds, count(*) AS videos
  FROM recordings GROUP BY month
), minutes AS (
  -- A minute can contain many segments, and both caption sources may
  -- transcribe the same words. Count it at most once per recording and term.
  SELECT term, r.month, r.id, r.broadcast_date, m.start_ms / 60000 AS minute,
         min(m.start_ms) AS ms
  FROM terms
  JOIN archive_topics t ON t.slug = terms.slug AND t.status = 'published'
  JOIN archive_topic_mentions m ON m.topic_id = t.id
  JOIN recordings r ON r.id = m.video_id
  WHERE m.snippet ~* ('\m' || term || '\M')
    AND m.start_ms >= 0 AND m.start_ms < r.duration_seconds * 1000 AND m.end_ms > m.start_ms
  GROUP BY 1,2,3,4,5
), stretches AS (
  SELECT term, month, id, broadcast_date, min(ms) AS ms, count(*) AS density
  FROM minutes GROUP BY term, month, id, broadcast_date, minute / 10
), picks AS (
  -- Tie-break on the recording's total matching minutes, then stable IDs.
  SELECT DISTINCT ON (term, month) term, month, id, broadcast_date, ms, density,
         sum(density) OVER (PARTITION BY term, month) AS hits
  FROM stretches
  ORDER BY term, month, density DESC, sum(density) OVER (PARTITION BY term, id) DESC, id, ms
), series AS (
  SELECT p.month, json_object_agg(term, json_strip_nulls(json_build_object(
    'hits', hits, 'density', density, 'video', p.id, 'date', p.broadcast_date, 'ms', ms,
    'youtube', v.youtube_id, 'chapter', c.title
  )) ORDER BY term) AS topics
  FROM picks p JOIN videos v ON v.id = p.id
  LEFT JOIN LATERAL (
    SELECT title FROM archive_video_chapters
    WHERE video_id = p.id AND status = 'published' AND start_ms <= p.ms AND end_ms > p.ms
    ORDER BY start_ms DESC, id LIMIT 1
  ) c ON true
  GROUP BY p.month
)
SELECT '[' || string_agg(json_build_object(
  'month', c.month, 'seconds', c.seconds, 'videos', c.videos,
  'topics', coalesce(s.topics, '{}'::json)
)::text, E',\n' ORDER BY c.month) || ']'
FROM coverage c LEFT JOIN series s USING (month);
COMMIT;
