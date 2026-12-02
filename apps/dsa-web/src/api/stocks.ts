import apiClient from './index';
import { toCamelCase } from './utils';

export type StockBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
};

export type StockHistory = {
  stockCode: string;
  stockName: string | null;
  period: string;
  source?: string | null;
  data: StockBar[];
};

export type StockQuote = {
  stockCode: string;
  stockName: string | null;
  currentPrice: number;
  change: number | null;
  changePercent: number | null;
  updateTime: string | null;
  source?: string | null;
  fetchedAt?: string | null;
};

export type StockDataCheck = {
  quote: StockQuote | null;
  history: StockHistory;
  attempts: {
    dataset: string;
    provider: string;
    success: boolean;
    errorType: string | null;
    error: string | null;
  }[];
};

export type ExtractItem = {
  code?: string | null;
  name?: string | null;
  confidence: string;
};

export type ExtractFromImageResponse = {
  codes: string[];
  items?: ExtractItem[];
  rawText?: string;
};

export const stocksApi = {
  async checkData(symbol: string): Promise<StockDataCheck> {
    const response = await apiClient.get(`/api/v1/stocks/${encodeURIComponent(symbol)}/data-check`, { timeout: 60000 });
    return toCamelCase<StockDataCheck>(response.data);
  },

  async getHistory(stockCode: string, period: 'daily' | 'weekly' | 'monthly', days: number, completedOnly?: boolean): Promise<StockHistory> {
    const response = await apiClient.get(`/api/v1/stocks/${encodeURIComponent(stockCode)}/history`, {
      params: { period, days, completed_only: completedOnly },
    });
    return toCamelCase<StockHistory>(response.data);
  },

  async getQuote(stockCode: string): Promise<StockQuote> {
    const response = await apiClient.get(`/api/v1/stocks/${encodeURIComponent(stockCode)}/quote`);
    return toCamelCase<StockQuote>(response.data);
  },

  async extractFromImage(file: File): Promise<ExtractFromImageResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const headers: { [key: string]: string | undefined } = { 'Content-Type': undefined };
    const response = await apiClient.post(
      '/api/v1/stocks/extract-from-image',
      formData,
      {
        headers,
        timeout: 60000, // Vision API can be slow; 60s
      },
    );

    const data = response.data as { codes?: string[]; items?: ExtractItem[]; raw_text?: string };
    return {
      codes: data.codes ?? [],
      items: data.items,
      rawText: data.raw_text,
    };
  },

  async parseImport(file?: File, text?: string): Promise<ExtractFromImageResponse> {
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      const headers: { [key: string]: string | undefined } = { 'Content-Type': undefined };
      const response = await apiClient.post('/api/v1/stocks/parse-import', formData, { headers });
      const data = response.data as { codes?: string[]; items?: ExtractItem[] };
      return { codes: data.codes ?? [], items: data.items };
    }
    if (text) {
      const response = await apiClient.post('/api/v1/stocks/parse-import', { text });
      const data = response.data as { codes?: string[]; items?: ExtractItem[] };
      return { codes: data.codes ?? [], items: data.items };
    }
    throw new Error('请提供文件或粘贴文本');
  },
};
