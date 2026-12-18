import type { ArchivePeriodOption } from '../../types/api';
import { uniquePeriodOptions } from './exploreModel';

export const allEventsHref = '/explore?view=events';

const phaseOrder = { leadup: 0, event: 1, fallout: 2 } as const;

export const eventPhaseLabels = { leadup: 'Leadup', event: 'Event', fallout: 'Fallout' } as const;

type EventPeriod = ArchivePeriodOption & { kind: keyof typeof phaseOrder };

// These curated event slugs use a different stem from their surrounding windows.
const eventStems = new Map([
  ['2020-election-week', '2020-election'],
  ['january-6-capitol-attack', 'january-6'],
  ['dobbs-decision', 'dobbs'],
  ['trump-assassination-attempt-2024', 'trump-assassination-attempt'],
]);

function isEventPeriod(period: ArchivePeriodOption): period is EventPeriod {
  return Object.hasOwn(phaseOrder, period.kind);
}

function eventStem({ kind, slug }: EventPeriod) {
  return kind === 'event' ? (eventStems.get(slug) ?? slug) : slug.replace(/-(leadup|fallout)$/, '');
}

export function eventCollections(periods: ArchivePeriodOption[], selected?: ArchivePeriodOption) {
  const groups = new Map<string, EventPeriod[]>();
  for (const period of uniquePeriodOptions(selected ? [selected] : [], periods).filter(
    isEventPeriod
  )) {
    const stem = eventStem(period);
    const windows = groups.get(stem) ?? [];
    windows.push(period);
    groups.set(stem, windows);
  }

  return [...groups.entries()]
    .map(([stem, windows]) => {
      // Some archive windows overlap. Keep the story in leadup, event, fallout order.
      windows.sort(
        (a, b) => phaseOrder[a.kind] - phaseOrder[b.kind] || a.date_from.localeCompare(b.date_from)
      );
      const primary = windows.find((period) => period.kind === 'event') ?? windows[0];
      return { stem, primary, windows };
    })
    .sort(
      (a, b) =>
        b.primary.date_to.localeCompare(a.primary.date_to) ||
        a.primary.label.localeCompare(b.primary.label)
    );
}

export function filterEventCollections(
  collections: ReturnType<typeof eventCollections>,
  query: string
) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return collections.filter(({ windows }) => {
    const searchable = windows
      .map(({ slug, label, description, date_from, date_to }) =>
        [slug, label, description, date_from, date_to].join(' ')
      )
      .join(' ')
      .toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
}

export function eventPeriodHref(period: EventPeriod) {
  return `/explore?${new URLSearchParams({ kind: period.kind, period: period.slug })}`;
}

const eventDateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatEventDates({ date_from, date_to }: ArchivePeriodOption) {
  return eventDateFormat.formatRange(new Date(date_from), new Date(date_to));
}
