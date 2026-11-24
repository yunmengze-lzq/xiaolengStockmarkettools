import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { stocksApi, type StockHistory, type StockQuote } from '../../api/stocks';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import { resolveQuoteSymbol } from '../../utils/quoteSymbol';
import { Card } from '../common';

type Sample = { symbol: string; quote: StockQuote | null; history: StockHistory | null };

export function QuoteDataCheck() {
  const zh = useUiLanguage().language === 'zh';
  const [params] = useSearchParams();
  const [query, setQuery] = useState(resolveQuoteSymbol(params.get('symbol') ?? '') ?? 'QQQ');
  const [sample, setSample] = useState<Sample>();
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);

  async function check() {
    const symbol = resolveQuoteSymbol(query);
    setInvalid(!symbol);
    if (!symbol || busy) return;
    setBusy(true);
    setSample(undefined);
    try {
      const [quote, history] = await Promise.allSettled([
        stocksApi.getQuote(symbol),
        stocksApi.getHistory(symbol, 'daily', 60),
      ]);
      setSample({ symbol, quote: quote.status === 'fulfilled' ? quote.value : null, history: history.status === 'fulfilled' ? history.value : null });
    } finally {
      setBusy(false);
    }
  }

  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 59);
  const dailyBars = sample?.history?.data.filter(bar => bar.date >= cutoff.toISOString().slice(0, 10)) ?? [];
  const providerName = (source?: string | null) => source && ['yahoo_chart', 'yfinance', 'YfinanceFetcher'].includes(source) ? 'Yahoo Finance' : (source ?? (zh ? '来源未返回' : 'No source reported'));

  return <section id="quote-check" className="scroll-mt-4"><Card title={zh ? '检查行情' : 'Check quotes and history'} subtitle={zh ? '通过工作台使用的接口查一次报价和近 60 天日线。' : 'Check a quote and 60 calendar days of daily bars through the same APIs as the workspace.'} variant="bordered" padding="md">
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void check(); }}>
      <label className="min-w-0 flex-1 text-sm">{zh ? '股票、ETF 或指数' : 'Stock, ETF or index'}
        <input className="input-surface mt-1 block min-h-11 w-full rounded-lg px-3" value={query} disabled={busy} onChange={event => { setQuery(event.target.value); setInvalid(false); }} placeholder="QQQ / NVDA / ^IXIC" aria-invalid={invalid} />
      </label>
      <button type="submit" disabled={busy} className="btn-primary min-h-11">{busy ? (zh ? '检查中…' : 'Checking…') : (zh ? '检查' : 'Check')}</button>
    </form>
    {invalid && <p role="alert" className="mt-2 text-sm text-warning">{zh ? '请输入代码，例如 QQQ、NVDA、^IXIC。' : 'Enter a ticker, such as QQQ, NVDA or ^IXIC.'}</p>}
    {sample && <div role="status" className="mt-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-border p-3 text-sm">
          <h3 className="font-semibold">{sample.symbol} · {zh ? '最新报价' : 'Latest quote'}</h3>
          {sample.quote ? <p className="mt-1 break-words text-secondary-text">
            {sample.quote.currentPrice.toLocaleString()} · {providerName(sample.quote.source)}<br />
            {zh ? '报价时间：' : 'Quote time: '}{sample.quote.updateTime ?? (zh ? '来源未提供' : 'Not provided')}
          </p> : <p className="mt-1 text-warning">{zh ? '未收到报价。检查代码、数据源和网络。' : 'No quote received. Check the symbol, provider and network.'}</p>}
        </div>
        <div className="rounded-lg border border-border p-3 text-sm">
          <h3 className="font-semibold">{sample.symbol} · {zh ? '历史 K 线' : 'Daily bars'}</h3>
          {dailyBars.length ? <p className="mt-1 break-words text-secondary-text">
            {dailyBars.length} {zh ? '根日线' : 'bars'} · {providerName(sample.history?.source)}<br />
            {zh ? '最后一根：' : 'Last bar: '}{dailyBars.at(-1)?.date}
          </p> : <p className="mt-1 text-warning">{zh ? '近 60 天未收到有效日线。单独检查历史行情来源。' : 'No daily bars in the last 60 days. Check the history provider separately.'}</p>}
        </div>
      </div>
      <Link className="inline-flex min-h-11 items-center text-sm text-primary underline" to={`/?symbol=${encodeURIComponent(sample.symbol)}`}>{zh ? '返回查看行情' : 'Open this quote'}</Link>
    </div>}
  </Card></section>;
}
