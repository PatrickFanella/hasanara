import data from '../../../data/explore.json';

export type Match = {
  hits: number;
  density: number;
  video: string;
  date: string;
  ms: number;
  youtube: string;
  chapter?: string;
};

export type Month = {
  month: string;
  seconds: number;
  videos: number;
  topics: Record<string, Match | undefined>;
};

export const months: Month[] = data;
export const terms = [...new Set(months.flatMap((m) => Object.keys(m.topics)))].sort();
export const latest = months[months.length - 1];

export function rate(month: Month, term: string) {
  return ((month.topics[term]?.hits ?? 0) * 360000) / month.seconds;
}

export function trendHref(term: string, month: string) {
  return '/explore?' + new URLSearchParams({ view: 'trends', q: term, month });
}

export function previousMonth(month: string) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

// Require a full three-month baseline before calling a term new or returning.
// A gap in the archive is not a month of silence.
export function changes(history: Month[], current: Month, subjects: string[]) {
  const previous = history.find((m) => m.month === previousMonth(current.month));
  if (!previous) return [];
  const before = history.filter((m) => m.month < current.month);
  const baseline = before.slice(-3);
  const continuous =
    baseline.length === 3 &&
    baseline.every((m, i) => m.month === previousMonth(baseline[i + 1]?.month ?? current.month));
  return subjects
    .map((term) => {
      const now = rate(current, term);
      const then = rate(previous, term);
      const returning = now > 0 && continuous && baseline.every((m) => !m.topics[term]);
      const label = returning
        ? before.some((m) => m.topics[term])
          ? 'Resurfacing'
          : 'First match'
        : now > then
          ? 'Rising'
          : now < then
            ? 'Falling'
            : 'Unchanged';
      return { term, now, then, label };
    })
    .sort((a, b) => Math.abs(b.now - b.then) - Math.abs(a.now - a.then));
}

// One sustained discussion per year. Prefer a named chapter on ties, then
// the month where the term came up most often per recorded hour.
export function deepCuts(history: Month[], term: string) {
  const seen = new Set<string>();
  return history
    .flatMap((month) => {
      const pick = month.topics[term];
      return pick ? [{ pick, month, frequency: rate(month, term) }] : [];
    })
    .sort(
      (a, b) =>
        b.pick.density - a.pick.density ||
        Number(Boolean(b.pick.chapter)) - Number(Boolean(a.pick.chapter)) ||
        b.frequency - a.frequency
    )
    .filter(({ month }) => {
      const year = month.month.slice(0, 4);
      if (seen.has(year)) return false;
      seen.add(year);
      return true;
    });
}
