import { expect, it } from 'vitest';
import {
  changes,
  deepCuts,
  months,
  previousMonth,
  rate,
  terms,
  type Month,
} from '../features/archive/exploreTrends';

function entry(month: string, hits = 0, seconds = 3600, density = 1): Month {
  return {
    month,
    seconds,
    videos: 1,
    topics: hits
      ? {
          Labor: { hits, density, date: month + '-01', ms: 1500, video: month, youtube: 'example' },
        }
      : {},
  };
}

it('compares matching minutes per 100 hours across year boundaries', () => {
  const history = [entry('2023-12', 4), entry('2024-01', 6, 7200)];
  expect(previousMonth('2024-01')).toBe('2023-12');
  expect(rate(history[0], 'Labor')).toBe(400);
  expect(changes(history, history[1], ['Labor'])).toEqual([
    { term: 'Labor', now: 300, then: 400, label: 'Falling' },
  ]);
  expect(changes(history, entry('2024-03', 2), ['Labor'])).toEqual([]);
});

it('requires uninterrupted coverage to distinguish new and returning terms', () => {
  const now = entry('2024-05', 4);
  const baseline = [entry('2024-02'), entry('2024-03'), entry('2024-04')];
  const result = (history: Month[]) => changes(history, now, ['Labor'])[0].label;
  expect(result(baseline)).toBe('First match');
  expect(result([entry('2024-01', 4), ...baseline])).toBe('Resurfacing');
  expect(result([entry('2024-01', 4), ...baseline.slice(1)])).toBe('Rising');
});

it('ranks concentrated discussions above raw totals and limits each year to one pick', () => {
  const history = [
    entry('2022-09', 12, 3600, 5),
    entry('2023-01', 400, 36000, 4),
    entry('2023-10', 10, 3600, 7),
    entry('2024-01'),
  ];
  expect(deepCuts(history, 'Labor').map((c) => c.month.month)).toEqual(['2023-10', '2022-09']);
});

it('ships ordered coverage and playable citations with valid matching-minute counts', () => {
  expect(terms).toContain('Trump');
  expect(months.map((m) => m.month)).toEqual([...new Set(months.map((m) => m.month))].sort());
  for (const m of months) {
    expect(m.seconds).toBeGreaterThan(0);
    expect(m.videos).toBeGreaterThan(0);
    for (const pick of Object.values(m.topics)) {
      expect(pick?.date.slice(0, 7)).toBe(m.month);
      expect(pick?.video).toMatch(/^[a-f0-9-]{36}$/);
      expect(pick?.youtube).toMatch(/^[\w-]{11}$/);
      expect(pick?.ms).toBeGreaterThanOrEqual(0);
      expect(pick?.density).toBeGreaterThan(0);
      expect(pick?.density).toBeLessThanOrEqual(Math.min(10, pick!.hits));
    }
  }
});
