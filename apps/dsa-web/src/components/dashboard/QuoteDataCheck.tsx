import { Activity, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { stocksApi, type StockDataCheck } from '../../api/stocks';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { DataProviderCapability } from '../../types/dataCapability';
import { formatDateTime } from '../../utils/format';
import { resolveQuoteSymbol } from '../../utils/quoteSymbol';
import { Badge, Card } from '../common';

const providers: Record<string, string> = {
  tencent: '腾讯财经', TencentFetcher: '腾讯财经', yahoo_chart: 'Yahoo Finance',
  yfinance: 'Yahoo Finance', YfinanceFetcher: 'Yahoo Finance', AkshareFetcher: 'AkShare',
  EfinanceFetcher: '东方财富', efinance: '东方财富',
};
const presets = [
  ['QQQ', 'QQQ'], ['00700.HK', '腾讯控股'], ['688836', '宇树科技'],
] as const;

interface QuoteDataCheckProps {
  availableProviders: DataProviderCapability[];
  loading: boolean;
  loadError: string;
  onRetry: () => void;
}

export function QuoteDataCheck({ availableProviders, loading, loadError, onRetry }: QuoteDataCheckProps) {
  const zh = useUiLanguage().language === 'zh';
  const [params] = useSearchParams();
  const [query, setQuery] = useState(resolveQuoteSymbol(params.get('symbol') ?? '') ?? '');
  const [sample, setSample] = useState<{ symbol: string; result: StockDataCheck }>();
  const [busy, setBusy] = useState(false);
  const [marketBusy, setMarketBusy] = useState(false);
  const [marketChecks, setMarketChecks] = useState<Array<{ code: string; result: StockDataCheck | null }>>([]);
  const [checkedAt, setCheckedAt] = useState<number>();
  const [error, setError] = useState('');

  async function check(value: string) {
    const symbol = resolveQuoteSymbol(value);
    if (!symbol) {
      setError(zh ? '请输入股票、ETF 或指数代码。' : 'Enter a stock, ETF or index symbol.');
      return;
    }
    if (busy) return;
    setQuery(symbol);
    setBusy(true);
    setError('');
    setSample(undefined);
    try {
      setSample({ symbol, result: await stocksApi.checkData(symbol) });
    } catch {
      setError(zh ? '检查请求未完成。请稍后重试。' : 'The check did not complete. Try again shortly.');
    } finally {
      setBusy(false);
    }
  }

  async function checkMarkets() {
    setMarketBusy(true);
    setMarketChecks([]);
    setCheckedAt(undefined);
    for (const [code] of presets) {
      const result = await stocksApi.checkData(code).catch(() => null);
      setMarketChecks(previous => [...previous, { code, result }]);
    }
    setCheckedAt(Date.now());
    setMarketBusy(false);
  }

  const result = sample?.result;
  const quote = result?.quote;
  const daily = result?.history.data ?? [];
  const lastBar = daily.at(-1);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 60);
  const recent = daily.filter(bar => bar.date >= cutoff.toISOString().slice(0, 10)).length;

  function providerName(source?: string | null) {
    if (!source) return '—';
    if (source === 'tencent' || source === 'TencentFetcher') return zh ? '腾讯财经' : 'Tencent Finance';
    if (source === 'efinance' || source === 'EfinanceFetcher') return zh ? '东方财富' : 'Eastmoney';
    return providers[source] ?? source;
  }
  function failureReason(type: string | null, detail: string | null) {
    if (!zh) return detail ?? type;
    const value = `${type ?? ''} ${detail ?? ''}`;
    if (/timeout|timed out|超时/i.test(value)) return '请求超时';
    if (/SSL|TLS|certificate/i.test(value)) return 'TLS 连接失败';
    if (/404/.test(value)) return '来源找不到该代码';
    if (/429|ratelimit|限流/i.test(value)) return '来源限流';
    if (/unavailable|未配置|熔断/i.test(value)) return '来源未配置或暂不可用';
    if (/empty|incomplete|暂无|未获取/i.test(value)) return '来源未返回有效数据';
    if (/connect|resolve|DNS|网络/i.test(value)) return '连接失败，检查网络或 DNS';
    if (/unsupported/i.test(value)) return '来源不覆盖该市场或代码';
    return detail || '来源未返回具体原因';
  }

  return <section id="quote-check" className="scroll-mt-4">
    <Card title={zh ? '行情来源' : 'Quote sources'} variant="bordered" padding="sm">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void checkMarkets()} disabled={marketBusy || busy} className="btn-primary text-sm"><span className="action-icon"><Activity className="size-4" aria-hidden="true" /></span>{marketBusy ? (zh ? '检测中…' : 'Checking…') : (zh ? '检测三地行情' : 'Check three markets')}</button>
        <Link to="/settings?category=data_source" className="inline-flex min-h-11 items-center px-2 text-sm text-primary underline">{zh ? '配置行情来源' : 'Configure sources'}</Link>
      </div>
      {loading && !availableProviders.length && <p className="py-3 text-sm text-secondary-text">{zh ? '正在读取已启用的来源…' : 'Loading enabled providers…'}</p>}
      {loadError && <div role="alert" className="flex flex-wrap items-center gap-x-3 py-2 text-sm text-warning">
        <span>{zh ? '读取行情来源失败' : 'Could not load quote providers'}</span>
        <button type="button" className="min-h-11 underline" onClick={onRetry}>{zh ? '重试行情' : 'Retry quote providers'}</button>
      </div>}
      {!loading && !loadError && !availableProviders.length && <p className="py-3 text-sm text-secondary-text">{zh ? '没有启用的行情来源。' : 'No enabled market data providers.'}</p>}
      {availableProviders.length > 0 && <ul className="mt-2 divide-y divide-border">
        {availableProviders.map(provider => {
          const name = providerName(provider.name);
          const checks = marketChecks.flatMap(({ result }) => result?.attempts.filter(attempt => providerName(attempt.provider) === name) ?? []);
          const successes = checks.some(attempt => attempt.success);
          const failure = checks.find(attempt => !attempt.success);
          const states = {
            sampled: { label: zh ? '抽样有数据' : 'Samples received', variant: 'success' },
            incomplete: { label: zh ? '抽样部分成功' : 'Some samples received', variant: 'warning' },
            failed: { label: zh ? '抽样失败' : 'Sample failed', variant: 'danger' },
            unavailable: { label: zh ? '暂不可用' : 'Unavailable', variant: 'danger' },
            partial: { label: zh ? '部分可用' : 'Partial', variant: 'warning' },
            ok: { label: zh ? '已就绪' : 'Ready', variant: 'default' },
            unknown: { label: zh ? '未检测' : 'Unchecked', variant: 'default' },
            unconfigured: { label: zh ? '未配置' : 'Unconfigured', variant: 'default' },
          } as const;
          let status: typeof states[keyof typeof states] = states[provider.cooldown ? 'unavailable' : provider.status];
          if (failure) status = successes ? states.incomplete : states.failed;
          else if (successes) status = states.sampled;
          const coverage = [['quote.realtime', zh ? '报价' : 'Quotes'], ['kline.daily', zh ? '日线' : 'Daily bars']] as const;
          const marketLabels: Record<string, string> = zh ? { cn: 'A 股', hk: '港股', us: '美股', jp: '日本', kr: '韩国', tw: '台湾' } : { cn: 'CN', hk: 'HK', us: 'US', jp: 'JP', kr: 'KR', tw: 'TW' };
          const capabilities = coverage.flatMap(([key, label]) => provider.datasetMarkets[key]?.length
            ? [`${label} ${provider.datasetMarkets[key].map(market => marketLabels[market] ?? market.toUpperCase()).join('、')}`]
            : []);
          return <li key={provider.name} className="min-w-0 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-sm font-medium"><span className="min-w-0 [overflow-wrap:anywhere]">{name === provider.name ? provider.label : name}</span><Badge variant={status.variant}>{status.label}</Badge></div>
            <p className="mt-1 text-xs leading-5 text-secondary-text">{capabilities.join(' · ')}</p>
            {(failure || provider.lastError) && <p className="mt-1 break-words text-xs text-warning">{failureReason(failure?.errorType ?? null, failure?.error ?? provider.lastError ?? null)}</p>}
          </li>;
        })}
      </ul>}
      {marketChecks.length > 0 && <div className="my-2 rounded-lg border border-border p-3 text-sm" role="status">
        <p className="font-medium">{zh ? '抽样检测结果' : 'Market samples'}{checkedAt && <span className="ml-2 text-xs text-secondary-text">{formatDateTime(new Date(checkedAt).toISOString())}</span>}</p>
        <ul className="mt-2 space-y-2">
          {marketChecks.map(({ code, result }) => {
            const quoteSource = result?.quote?.source;
            const dailySource = result?.history.data.length ? result.history.source : null;
            const failedAttempt = [...(result?.attempts ?? [])].reverse().find(attempt => !attempt.success);
            return <li key={code} className="text-xs leading-5 text-secondary-text">
              <strong className="mr-2 font-medium text-foreground">{code}</strong>
              {result
                ? `${zh ? '报价' : 'Quote'} ${providerName(quoteSource)} · ${zh ? '日线' : 'Bars'} ${providerName(dailySource)}`
                : (zh ? '检测请求失败' : 'Check failed')}
              {result && !result.quote && !dailySource && failedAttempt && <span className="block text-warning">{failureReason(failedAttempt.errorType, failedAttempt.error)}</span>}
            </li>;
          })}
        </ul>
      </div>}
      <details open={params.has('symbol') || undefined} className="mt-1 border-t border-border">
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-secondary-text">{zh ? '检查某只股票的报价和日线' : 'Check a specific ticker'}</summary>
        <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); void check(query); }}>
          <label className="min-w-0 flex-1 text-sm">{zh ? '股票名或代码' : 'Ticker or name'}
            <input className="input-surface mt-1 block min-h-11 w-full rounded-lg px-3" value={query} disabled={busy || marketBusy} onChange={event => { setQuery(event.target.value); setError(''); }} />
          </label>
          <button type="submit" disabled={busy || marketBusy} className="btn-secondary shrink-0 text-sm"><Search className="size-4 text-primary" aria-hidden="true" />{busy ? (zh ? '检查中…' : 'Checking…') : (zh ? '检查' : 'Check')}</button>
        </form>
      {error && <p role="alert" className="mt-1 text-sm text-warning">{error}</p>}
      {sample && result && <div className="mt-2">
        <ul className="divide-y divide-border border-y border-border text-sm" aria-live="polite">
          <li className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{sample.symbol} · {zh ? '最新报价' : 'Latest quote'}</h3><Badge variant={quote ? 'success' : 'danger'}>{quote ? providerName(quote.source) : (zh ? '缺少报价' : 'Missing quote')}</Badge></div>
            {quote && <p className="mt-1 break-words text-xs text-secondary-text">{quote.currentPrice.toLocaleString()} · {zh ? '源端时间' : 'Provider time'} {quote.updateTime ?? '—'}</p>}
          </li>
          <li className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{zh ? '近 60 天日线' : 'Daily bars · last 60 days'}</h3><Badge variant={recent ? 'success' : 'warning'}>{recent ? providerName(result.history.source) : (zh ? '无近期日线' : 'No recent bars')}</Badge></div>
            {lastBar && <p className="mt-1 text-xs text-secondary-text">{recent} {zh ? '根 · 最后日期' : 'bars · last date'} {lastBar.date}</p>}
          </li>
        </ul>
        {result.attempts.length > 0 ? <details className="text-sm" open={!quote || !recent || undefined}>
          <summary className="min-h-11 cursor-pointer py-3 font-medium">{zh ? '此次请求经过的来源' : 'Sources tried for this check'}</summary>
          <ul className="space-y-2">
            {result.attempts.map((attempt, index) => <li key={index} className="flex flex-wrap justify-between gap-x-3 text-xs text-secondary-text">
              <span>{attempt.dataset === 'daily_data' ? (zh ? '日线' : 'Bars') : (zh ? '报价' : 'Quote')} · {providerName(attempt.provider)}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{attempt.success ? (zh ? '有数据' : 'Data received') : failureReason(attempt.errorType, attempt.error)}</span>
            </li>)}
          </ul>
        </details> : !quote && !recent && <p className="mt-2 text-sm text-secondary-text">{zh ? '没有记录到可用来源，请检查行情是否已启用。' : 'No provider attempts recorded. Check whether quotes are enabled.'}</p>}
        <Link className="inline-flex min-h-11 items-center text-sm text-primary underline" to={`/?symbol=${encodeURIComponent(sample.symbol)}`}>{zh ? '打开行情' : 'Open quotes'}</Link>
      </div>}
      </details>
    </Card>
  </section>;
}
