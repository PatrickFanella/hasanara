import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ExploreEvents from '../components/archive/ExploreEvents';
import { eventCollections } from '../features/archive/exploreEvents';
import type { ArchivePeriodOption } from '../types/api';

const period = (
  slug: string,
  label: string,
  kind: string,
  date_from: string,
  date_to: string,
  description?: string
): ArchivePeriodOption => ({
  slug,
  label,
  kind,
  date_from,
  date_to,
  description,
  total_duration_seconds: 0,
  video_count: 0,
});

const election = period('2024-election', 'Election 2024', 'event', '2024-01-01', '2024-11-06');
const leadup = period(
  '2024-election-leadup',
  'Election 2024 Leadup',
  'leadup',
  '2024-10-01',
  '2024-11-05',
  'The run-up to the 2024 U.S. election'
);
const fallout = period(
  '2024-election-fallout',
  'Election 2024 Fallout',
  'fallout',
  '2024-11-06',
  '2024-12-31'
);
const newerLeadup = period(
  '2026-midterms-leadup',
  '2026 Midterms Leadup',
  'leadup',
  '2026-10-01',
  '2026-11-03'
);

function renderEvents(props: Partial<Parameters<typeof ExploreEvents>[0]> = {}) {
  return render(
    <MemoryRouter>
      <ExploreEvents
        periods={[fallout, election, leadup, newerLeadup]}
        loading={false}
        error={false}
        retry={vi.fn()}
        {...props}
      />
    </MemoryRouter>
  );
}

describe('ExploreEvents', () => {
  it('keeps orphan windows reachable and searches descriptions within a collection', () => {
    renderEvents();
    expect(screen.getByRole('link', { name: /2026 Midterms Leadup/ })).toHaveAttribute(
      'href',
      '/explore?kind=leadup&period=2026-midterms-leadup'
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search events' }), {
      target: { value: 'run-up 2024' },
    });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Election 2024/ })).toHaveAttribute(
      'href',
      '/explore?kind=event&period=2024-election'
    );
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'no match' } });
    expect(screen.getByRole('status')).toHaveTextContent('No events match your search.');
  });

  it('orders phases when dates overlap and links to the specific recording dates', () => {
    renderEvents({ selected: fallout });
    expect(screen.getByRole('heading', { name: 'Election 2024 Fallout' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('link', { name: 'All events' })).toHaveAttribute(
      'href',
      '/explore?view=events'
    );
    const links = within(screen.getByRole('navigation', { name: 'Event timeline' })).getAllByRole(
      'link'
    );
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/explore?kind=leadup&period=2024-election-leadup',
      '/explore?kind=event&period=2024-election',
      '/explore?kind=fallout&period=2024-election-fallout',
    ]);
    expect(links[2]).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Election night/ })).toHaveAttribute(
      'href',
      '/episodes?date_from=2024-11-05&date_to=2024-11-05'
    );
    expect(screen.getByRole('link', { name: /The next day/ })).toHaveAttribute(
      'href',
      '/episodes?date_from=2024-11-06&date_to=2024-11-06'
    );
  });

  it('joins legacy event and phase slugs without folding in date periods', () => {
    const week = period(
      '2020-election-week',
      'Election Week 2020',
      'event',
      '2020-11-02',
      '2020-11-08'
    );
    const aftermath = period(
      '2020-election-fallout',
      'Election 2020 Fallout',
      'fallout',
      '2020-11-09',
      '2020-12-14'
    );
    const day = period(
      '2020-election-day',
      'Election Day 2020',
      'date',
      '2020-11-02',
      '2020-11-04'
    );
    expect(eventCollections([aftermath, day, week, week])).toEqual([
      { stem: '2020-election', primary: week, windows: [week, aftermath] },
    ]);
  });

  it('lets the visitor retry event loading', () => {
    const retry = vi.fn();
    renderEvents({ periods: [], error: true, retry });
    expect(screen.getByRole('alert')).toHaveTextContent('Event listings could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry events' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
