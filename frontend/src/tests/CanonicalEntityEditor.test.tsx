import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminLabelIntelligence from '../routes/admin/AdminLabelIntelligence';
import { http } from '../services/api';

vi.mock('../services/api', () => ({
  http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));

const source = {
  id: 'source',
  label: 'Guest Name',
  slug: 'guest-name',
  kind: 'person',
  status: 'review',
  parent_id: null,
  canonical_id: null,
  aliases: [],
  history: [],
};
const target = {
  ...source,
  id: 'target',
  label: 'Canonical Guest',
  slug: 'canonical-guest',
  status: 'published',
};
const assignment = {
  id: 'cue',
  unit_type: 'segment',
  video_id: 'broadcast',
  start_ms: 12500,
  status: 'candidate',
  publish_tier: 'bronze',
  evidence_count: 1,
  evidence: [{ text: 'Interview cue' }],
};

function response<T>(value: T) {
  return { json: () => Promise.resolve(value) } as never;
}

function workspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <AdminLabelIntelligence />
      </BrowserRouter>
    </QueryClientProvider>
  );
  return userEvent.setup();
}

describe('canonical entity workspace', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(http.get).mockImplementation((url, options) => {
      if (url === 'admin/archive/entities') {
        const params = options?.searchParams as Record<string, string>;
        return params.q?.startsWith('Canonical')
          ? response({ items: [target], has_more: false })
          : response({ items: [source], has_more: params.offset === '0' });
      }
      if (url === 'admin/archive/entities/target') return response(target);
      if (url === 'admin/archive/labels/source/assignments')
        return response({ items: [assignment] });
      return response(source);
    });
    vi.mocked(http.post).mockImplementation((url) =>
      response(
        url === 'admin/archive/entities/source/merge'
          ? { ...source, canonical_id: target.id, status: 'merged' }
          : source
      )
    );
  });

  it('uses the server page, searchable merge target, and explicit target ID', async () => {
    const user = workspace();
    expect(await screen.findByRole('heading', { name: 'Archive entities' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(http.get).toHaveBeenCalledWith(
        'admin/archive/entities',
        expect.objectContaining({ searchParams: expect.objectContaining({ offset: '25' }) })
      )
    );
    await user.click(await screen.findByText('Merge duplicate'));
    await user.type(
      screen.getByRole('textbox', { name: 'Find canonical merge target' }),
      'Canonical'
    );
    await user.click(await screen.findByRole('button', { name: 'Canonical Guest · person' }));
    await user.click(screen.getByRole('button', { name: 'Merge into selected entity' }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('admin/archive/entities/source/merge', {
        json: { target_id: 'target', reason: null },
      })
    );
    expect(await screen.findByText('Entities merged.')).toBeInTheDocument();
  });

  it('attaches a transcript cue with an appearance role before separately promoting evidence', async () => {
    const user = workspace();
    await user.type(await screen.findByRole('textbox', { name: 'VOD ID' }), 'broadcast');
    await user.type(screen.getByRole('spinbutton', { name: 'Timestamp (seconds)' }), '12.5');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Person role' }), 'guest');
    await user.click(screen.getByRole('button', { name: 'Attach transcript cue' }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('admin/archive/entities/source/assignments', {
        json: { video_id: 'broadcast', start_ms: 12500, person_role: 'guest', reason: null },
      })
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Promotion tier' }), 'gold');
    await user.click(screen.getByRole('button', { name: 'Promote with evidence' }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        'admin/archive/entities/source/assignments/cue/promote',
        { json: { tier: 'gold', reason: null } }
      )
    );
  });
});
