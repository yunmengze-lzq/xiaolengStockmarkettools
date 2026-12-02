import apiClient from './index';
import { toCamelCase } from './utils';

export type IntelligenceItem = {
  id: number;
  title: string;
  summary: string | null;
  url: string;
  source: string | null;
  sourceName: string | null;
  publishedAt: string | null;
  fetchedAt: string | null;
  market: string;
};

export type IntelligenceSource = {
  id: number;
  name: string;
  sourceType: string;
  enabled: boolean;
  market: string;
  scopeType?: string;
  scopeValue?: string | null;
  lastStatus: string | null;
  lastError?: string | null;
  lastFetchedAt: string | null;
};

type ListResponse<T> = { items: T[]; total: number };

export const intelligenceApi = {
  async configureSource(payload: { name: string; url: string; market: string; source_type: string; scope_type: 'market' | 'symbol'; scope_value?: string }, preview: boolean) {
    const response = await apiClient.post(preview ? '/api/v1/intelligence/sources/test' : '/api/v1/intelligence/sources', payload);
    return { count: Number(response.data.fetched_count ?? 0), samples: (response.data.sample_items ?? []) as { title: string }[], id: Number(response.data.id) };
  },
  async fetchSource(id: number) {
    await apiClient.post('/api/v1/intelligence/sources/' + id + '/fetch');
  },
  async enableDefaultSources(): Promise<void> {
    await apiClient.post('/api/v1/intelligence/sources/defaults', { enabled: true });
  },
  async listItems(params: { market?: string; query?: string; page?: number; pageSize?: number } = {}): Promise<ListResponse<IntelligenceItem>> {
    const response = await apiClient.get('/api/v1/intelligence/items', {
      params: {
        market: params.market,
        query: params.query,
        page: params.page ?? 1,
        page_size: params.pageSize ?? 50,
      },
    });
    return toCamelCase<ListResponse<IntelligenceItem>>(response.data);
  },

  async listSources(): Promise<ListResponse<IntelligenceSource>> {
    const response = await apiClient.get('/api/v1/intelligence/sources', { params: { page_size: 100 } });
    return toCamelCase<ListResponse<IntelligenceSource>>(response.data);
  },

  async translateItem(id: number): Promise<{ title: string; summary: string }> {
    const { data } = await apiClient.post<{ title: string; summary: string }>(`/api/v1/intelligence/items/${id}/translate`);
    return data;
  },

  async fetchEnabled(): Promise<void> {
    await apiClient.post('/api/v1/intelligence/sources/fetch-enabled', undefined, { timeout: 90000 });
  },
};
