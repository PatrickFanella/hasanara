import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import ExploreTimeline from '../components/archive/ExploreTimeline';
import type { ArchivePeriodOption } from '../types/api';

const month: ArchivePeriodOption = {
  slug: '2026-01',
  label: 'January 2026',
  kind: 'month',
  date_from: '2026-01-01',
  date_to: '2026-01-31',
  video_count: 0,
  total_duration_seconds: 0,
  coverage: { days: 31, vod_days: 14, no_stream_days: 3, unknown_days: 14 },
};

function Location() {
  const { pathname, search } = useLocation();
  return (
    <output aria-label="Location">
      {pathname}
      {search}
    </output>
  );
}

function renderTimeline(
  props: Partial<Parameters<typeof ExploreTimeline>[0]> = {},
  path = '/explore?kind=month'
) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ExploreTimeline
        periods={[month]}
        kind="month"
        loading={false}
        error={false}
        retry={() => {}}
        {...props}
      />
      <Location />
    </MemoryRouter>
  );
}

it('shows the date categories and lets the user switch with the keyboard', async () => {
  const user = userEvent.setup();
  renderTimeline();
  expect(screen.getByRole('button', { name: 'Months' })).toHaveAttribute('aria-pressed', 'true');
  screen.getByRole('button', { name: 'Holidays' }).focus();
  await user.keyboard('{Enter}');
  expect(screen.getByLabelText('Location')).toHaveTextContent('/explore?kind=holiday');
  expect(screen.getByRole('button', { name: 'Weeks' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Anniversaries' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Dates' })).toBeInTheDocument();
});

it('pages period links and searches across all dates without inventing recording counts', async () => {
  const user = userEvent.setup();
  const periods = Array.from({ length: 7 }, (_, i) => ({
    ...month,
    slug: `2026-0${i + 1}`,
    date_from: `2026-0${i + 1}-01`,
    date_to: `2026-0${i + 1}-28`,
    label: i === 6 ? 'July 2026' : `Month ${i + 1}`,
  }));
  renderTimeline({ periods });
  expect(screen.getAllByRole('link')).toHaveLength(6);
  expect(screen.getAllByText(/14 of 31 days archived/)).toHaveLength(6);
  expect(screen.queryByText(/0 VOD/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('link', { name: /July 2026/ })).toBeInTheDocument();
  await user.type(screen.getByRole('searchbox', { name: 'Search periods' }), '2026-01');
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('link', { name: /Month 1/ })).toHaveAttribute(
    'href',
    '/explore?kind=month&period=2026-01'
  );
  await user.clear(screen.getByRole('searchbox'));
  expect(screen.getAllByRole('link')).toHaveLength(6);
});

it('collapses the period browser for selected windows and keeps coverage discoverable', () => {
  renderTimeline({ selected: month }, '/explore?kind=month&period=2026-01');
  const details = screen.getByText('Browse periods').closest('details');
  expect(details).not.toHaveAttribute('open');
  expect(screen.getByText(/14 of 31 days archived/).closest('a')).toHaveAttribute(
    'aria-current',
    'true'
  );
});

it('populates a custom range from the URL and rejects backwards dates before navigating', async () => {
  const user = userEvent.setup();
  renderTimeline({}, '/explore?date_from=2026-02-01&date_to=2026-02-28&granularity=week');
  const details = screen.getByText('Browse periods').closest('details');
  expect(details).not.toHaveAttribute('open');
  const custom = screen.getByText('Custom date range');
  custom.closest('details')?.setAttribute('open', '');
  const from = screen.getByLabelText('From');
  const to = screen.getByLabelText('To');
  const granularity = screen.getByLabelText('Granularity');
  expect(from).toHaveValue('2026-02-01');
  expect(to).toHaveValue('2026-02-28');
  expect(granularity).toHaveValue('week');
  fireEvent.change(from, { target: { value: '2026-03-01' } });
  await user.click(screen.getByRole('button', { name: 'Apply range' }));
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Choose a start date on or before the end date.'
  );
  fireEvent.change(to, { target: { value: '2026-03-31' } });
  await user.selectOptions(granularity, 'month');
  await user.click(screen.getByRole('button', { name: 'Apply range' }));
  expect(screen.getByLabelText('Location')).toHaveTextContent(
    '/explore?date_from=2026-03-01&date_to=2026-03-31&granularity=month'
  );
});

it('exposes a retry action when period loading fails', async () => {
  const retry = vi.fn();
  renderTimeline({ periods: [], error: true, retry });
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load periods.');
  await userEvent.click(screen.getByRole('button', { name: 'Retry periods' }));
  expect(retry).toHaveBeenCalledOnce();
});
