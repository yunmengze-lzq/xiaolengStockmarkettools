import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import IntelligencePage from '../IntelligencePage';

const api = vi.hoisted(() => ({
  listItems: vi.fn(),
  listSources: vi.fn(),
  fetchEnabled: vi.fn(),
  enableDefaultSources: vi.fn(),
}));

vi.mock('../../api/intelligence', () => ({ intelligenceApi: api }));

describe('IntelligencePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listSources.mockResolvedValue({ items: [], total: 0 });
    api.listItems.mockResolvedValue({ items: [{
      id: 1,
      title: 'Untrusted article link',
      summary: null,
      url: 'javascript:alert(1)',
      source: 'Test source',
      sourceName: 'Test source',
      publishedAt: null,
      fetchedAt: '2026-11-20T04:15:00Z',
      market: 'us',
    }], total: 1 });
  });

  it('shows persisted items without opening unsafe source URLs and filters by market', async () => {
    render(<IntelligencePage />);

    expect(await screen.findByText('Untrusted article link')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Untrusted article link' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '美股' }));
    await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith({ market: 'us', query: undefined }));
  });

  it('explains where to configure an empty feed', async () => {
    api.listItems.mockResolvedValueOnce({ items: [], total: 0 });
    render(<IntelligencePage />);
    expect(await screen.findByText(/系统 → 接入与配置 → 新闻订阅/)).toBeInTheDocument();
    expect(api.enableDefaultSources).not.toHaveBeenCalled();
  });
});
