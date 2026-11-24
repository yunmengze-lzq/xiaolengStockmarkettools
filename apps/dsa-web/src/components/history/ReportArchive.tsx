import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { historyApi } from '../../api/history';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { HistoryItem } from '../../types/analysis';
import { resolveQuoteSymbol } from '../../utils/quoteSymbol';

const markets: Record<string, [string, string]> = {
  cn: ['A 股', 'China'], hk: ['港股', 'Hong Kong'], us: ['美股', 'US'],
  jp: ['日股', 'Japan'], kr: ['韩股', 'Korea'], tw: ['台股', 'Taiwan'],
  mixed: ['跨市场', 'Multiple markets'], multi: ['跨市场', 'Multiple markets'],
};
const PAGE_SIZE = 20;


export function ReportArchive({ market, onOpen, onDeleteMarket }: { market: boolean; onOpen: (item: HistoryItem) => void; onDeleteMarket?: () => Promise<void> }) {
  const zh = useUiLanguage().language === 'zh';
  const [code, setCode] = useState('');
  const [draft, setDraft] = useState('');
  const [dateDraft, setDateDraft] = useState('');
  const [day, setDay] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: HistoryItem[]; total: number }>();
  const [error, setError] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    historyApi.getList({ ...(market ? { reportType: 'market_review' as const } : { stockCode: code || undefined, excludeMarketReviews: true }), ...(day ? { startDate: day, endDate: day } : {}), page, limit: PAGE_SIZE }, { signal: controller.signal })
      .then(next => { if (!controller.signal.aborted) setResult(next); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [market, code, day, page, retry]);

  function reset() {
    setResult(undefined);
    setError(false);
  }
  const byDay = new Map<string, HistoryItem[]>();
  for (const item of result?.items ?? []) {
    if (!market && (item.reportType === 'market_review' || item.stockCode === 'MARKET')) continue;
    const date = item.createdAt?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? (zh ? '日期未知' : 'Unknown date');
    byDay.set(date, [...(byDay.get(date) ?? []), item]);
  }

  return <div className="space-y-3">
    <form className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-background p-2.5" onSubmit={event => {
      event.preventDefault();
      const value = !market && draft.trim() ? resolveQuoteSymbol(draft) : '';
      setInvalid(value === null);
      if (value === null || (value === code && dateDraft === day && page === 1)) return;
      reset(); setCode(value); setDay(dateDraft); setPage(1);
    }}>
      {!market && <label className="min-w-0 flex-1 text-sm">{zh ? '股票代码' : 'Ticker'}
        <input value={draft} placeholder={zh ? '全部股票' : 'All symbols'} className="input-surface mt-1 block min-h-11 w-full rounded-lg px-2" onChange={event => { setDraft(event.target.value); setInvalid(false); }} aria-invalid={invalid} />
      </label>}
      <label className="min-w-0 text-sm">{zh ? '报告日期' : 'Report date'}<input type="date" value={dateDraft} className="input-surface mt-1 block min-h-11 w-full rounded-lg px-2" onChange={event => setDateDraft(event.target.value)} /></label>
      <button className="btn-secondary min-h-11" type="submit">{zh ? '筛选' : 'Filter'}</button>
      {(code || day) && <button type="button" className="min-h-11 px-1 text-sm text-primary underline" onClick={() => { reset(); setDraft(''); setDateDraft(''); setInvalid(false); setCode(''); setDay(''); setPage(1); }}>{zh ? '清除' : 'Clear'}</button>}
    </form>
    {invalid && <p role="status" className="text-sm text-warning">{zh ? '请输入代码，例如 QQQ。' : 'Enter a ticker, such as QQQ.'}</p>}
    {error ? <p role="status" className="text-sm text-warning">{zh ? '历史报告读取失败。' : 'Could not load reports.'} <button className="min-h-11 underline" onClick={() => { reset(); setRetry(retry + 1); }}>{zh ? '重试' : 'Retry'}</button></p>
      : !result ? <p role="status" className="text-sm text-secondary-text">{zh ? '正在读取报告…' : 'Loading reports…'}</p>
      : !byDay.size ? <p className="rounded-lg border border-border p-3 text-sm text-secondary-text">{code || day ? (zh ? '没有符合条件的报告。' : 'No matching reports.') : market ? (zh ? '还没有大盘复盘。' : 'No market reviews yet.') : (zh ? '还没有个股历史报告。' : 'No stock reports yet.')}</p>
      : Array.from(byDay, ([day, items]) => <section key={day}>
        <h3 className="mb-1 font-mono text-sm font-semibold text-primary">{day}</h3>
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {items.map(item => {
            const time = item.createdAt?.match(/[T ](\d{2}:\d{2})/)?.[1];
            const label = market ? (item.stockName || (zh ? '大盘复盘' : 'Market review')) : Array.from(new Set([item.stockName, item.stockCode].filter(Boolean))).join(' · ');
            const marketName = item.region ? (markets[item.region.toLowerCase()]?.[zh ? 0 : 1] ?? item.region) : null;
            return <li key={item.id}><button type="button" onClick={() => onOpen(item)} className="flex min-h-12 w-full items-start gap-2 px-2.5 py-2 text-left hover:bg-hover">
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{label}</span><span className="text-xs text-muted-text">{[time, marketName, item.modelUsed].filter(Boolean).join(' · ')}</span></span>
              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-secondary-text" aria-hidden="true" />
            </button></li>;
          })}
        </ul>
      </section>)}
    {result && result.total > PAGE_SIZE && <div className="flex items-center justify-between gap-2 text-sm">
      <button type="button" className="btn-secondary min-h-11" disabled={page <= 1} onClick={() => { reset(); setPage(page - 1); }}>{zh ? '上一页' : 'Previous'}</button>
      <span>{page} / {Math.ceil(result.total / PAGE_SIZE)}</span>
      <button type="button" className="btn-secondary min-h-11" disabled={page * PAGE_SIZE >= result.total} onClick={() => { reset(); setPage(page + 1); }}>{zh ? '下一页' : 'Next'}</button>
    </div>}
    {onDeleteMarket && <details className="border-t border-border pt-1 text-xs text-secondary-text"><summary className="flex min-h-11 cursor-pointer items-center">{zh ? '管理复盘记录' : 'Manage reviews'}</summary><button type="button" className="min-h-11 text-danger underline" onClick={() => void onDeleteMarket()}>{zh ? '删除全部大盘复盘' : 'Delete all market reviews'}</button></details>}
  </div>;
}
