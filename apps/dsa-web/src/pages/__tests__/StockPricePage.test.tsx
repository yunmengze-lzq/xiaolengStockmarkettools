import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StockPricePage from '../StockPricePage';

const api = vi.hoisted(() => ({ getHistory: vi.fn(), getQuote: vi.fn() }));
vi.mock('../../api/stocks', () => ({ stocksApi: api }));
vi.mock('../../components/dashboard/PriceTerminal', () => ({ PriceTerminal: () => <canvas /> }));

describe('StockPricePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getHistory.mockResolvedValue({ stockCode: 'AAPL', stockName: 'Apple Inc.', period: 'daily', data: [
      { date: '2026-11-01', open: 100, high: 103, low: 99, close: 101, volume: 1000 },
      { date: '2026-11-02', open: 101, high: 105, low: 100, close: 104, volume: 1100 },
    ] });
    api.getQuote.mockRejectedValue(new Error('quote unavailable'));
  });

  it('keeps historical prices visible when the live quote fails and switches bar periods', async () => {
    render(<MemoryRouter initialEntries={['/stocks/AAPL']}><Routes><Route path="/stocks/:stockCode" element={<StockPricePage />} /></Routes></MemoryRouter>);

    expect(await screen.findByText('Apple Inc.')).toBeInTheDocument();
    expect(await screen.findByText(/最新报价暂缺，可刷新重试/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /AAPL 日线收盘价走势/ })).toBeInTheDocument();
    expect(api.getHistory).toHaveBeenCalledWith('AAPL', 'daily', 270);

    fireEvent.click(screen.getByRole('button', { name: '周线' }));
    expect(await screen.findByRole('img', { name: /AAPL 周线收盘价走势/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '月线' }));
    expect(await screen.findByRole('img', { name: /AAPL 月线收盘价走势，1 个数据点/ })).toBeInTheDocument();
    fireEvent.click(screen.getByText(/逐期行情与技术指标/));
    expect(screen.getByText('2,100')).toBeInTheDocument();
    await waitFor(() => expect(api.getHistory).toHaveBeenCalledWith('AAPL', 'daily', 1825));
    expect(api.getQuote).toHaveBeenCalledTimes(1);
  });
});
