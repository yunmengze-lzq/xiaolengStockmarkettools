import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { PriceTerminal } from '../components/dashboard/PriceTerminal';
import AnalyticFigure from '../components/common/AnalyticFigure';
import { Link, useParams } from 'react-router-dom';
import { stocksApi, type StockBar, type StockHistory, type StockQuote } from '../api/stocks';
import { useUiLanguage } from '../contexts/UiLanguageContext';

type Period = 'daily' | 'weekly' | 'monthly';
const WINDOWS = [30, 90, 180, 365, 1095] as const;

function numberText(value: number | null | undefined, digits = 2): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: digits }) : '—';
}

function quoteTimeText(value: string | null | undefined, language: 'zh' | 'en'): string {
  if (!value) return '—';
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

function aggregateBars(daily: StockBar[], period: Period): StockBar[] {
  if (period === 'daily') return daily;
  const byPeriod = new Map<string, StockBar>();
  for (const bar of daily) {
    const date = new Date(bar.date.slice(0, 10) + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime())) continue;
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    const key = period === 'monthly' ? bar.date.slice(0, 7) : date.toISOString().slice(0, 10);
    const prior = byPeriod.get(key);
    byPeriod.set(key, prior ? {
      date: bar.date, open: prior.open, close: bar.close,
      high: Math.max(prior.high, bar.high), low: Math.min(prior.low, bar.low),
      volume: prior.volume == null || bar.volume == null ? null : prior.volume + bar.volume,
    } : { ...bar });
  }
  return Array.from(byPeriod.values());
}

export default function StockPricePage() {
  const { stockCode = '' } = useParams();
  return <PriceWorkspace key={stockCode} stockCode={stockCode} />;
}

type SuppliedHistory = { bars: StockBar[]; name: string; source: string; unit: string };
export function PriceWorkspace({ stockCode, embedded = false, supplied }: { stockCode: string; embedded?: boolean; supplied?: SuppliedHistory }) {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const [period, setPeriod] = useState<Period>(() => {
    const saved = sessionStorage.getItem(`dsa.period.${stockCode}`);
    return saved === 'weekly' || saved === 'monthly' ? saved : 'daily';
  });
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(() => {
    const saved = Number(sessionStorage.getItem(`dsa.days.${stockCode}`));
    return WINDOWS.find(value => value === saved) ?? 180;
  });
  useEffect(() => {
    sessionStorage.setItem(`dsa.period.${stockCode}`, period);
    sessionStorage.setItem(`dsa.days.${stockCode}`, String(days));
  }, [stockCode, period, days]);
  const [history, setHistory] = useState<StockHistory | null>(null);
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [loading, setLoading] = useState(!supplied);
  const [error, setError] = useState('');
  const [quoteUnavailable, setQuoteUnavailable] = useState(false);
  const requestVersion = useRef(0);

  const historyDays = period === 'monthly' ? 1825 : period === 'weekly' ? Math.max(540, days + 450) : Math.max(180, days + 90);
  const [quoteReload, setQuoteReload] = useState(0);
  useEffect(() => {
    if (!stockCode || supplied) return;
    let active = true, pending = false;
    async function refresh() {
      if (pending || document.visibilityState === 'hidden') return;
      pending = true;
      try {
        const next = await stocksApi.getQuote(stockCode);
        if (active) { setQuote(next); setQuoteUnavailable(false); }
      } catch {
        if (active) setQuoteUnavailable(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 120_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [stockCode, supplied, quoteReload]);
  const load = useCallback(async () => {
    if (!stockCode || supplied) return;
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const nextHistory = await stocksApi.getHistory(stockCode, 'daily', historyDays);
      if (!nextHistory.data.length) throw new Error('Empty price history');
      if (version === requestVersion.current) setHistory(nextHistory);
    } catch {
      if (version === requestVersion.current) {
        setError(zh ? '历史行情获取失败。请检查代码、数据源或重试。' : 'Could not load price history. Check the symbol or data source and retry.');
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [historyDays, stockCode, zh, supplied]);

  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const historyBars = useMemo(() => {
    const daily = (supplied?.bars ?? history?.data ?? []).filter(bar =>
      Number.isFinite(Date.parse(bar.date)) && [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)
    ).sort((a, b) => a.date.localeCompare(b.date));
    if (!daily.length) return [];
    return aggregateBars(daily, period);
  }, [history, period, supplied?.bars]);
  const [candles, setCandles] = useState(() => localStorage.getItem('price.chart.type') !== 'line');
  const [redUp, setRedUp] = useState(() => localStorage.getItem('price.chart.palette') !== 'green-up');
  const [bands, setBands] = useState(() => localStorage.getItem('chart.boll') !== 'off');
  const [nine, setNine] = useState(() => localStorage.getItem('chart.nine') !== 'off');
  const [maPeriod, setMaPeriod] = useState(() => Number(localStorage.getItem('chart.ma') ?? 5));
  const [bollPeriod, setBollPeriod] = useState(() => Number(localStorage.getItem('chart.boll.period') || 20));
  const [sigma, setSigma] = useState(() => Number(localStorage.getItem('chart.boll.sigma') || 2));
  const [lag, setLag] = useState(() => Number(localStorage.getItem('chart.nine.lag') || 4));
  const bars = historyBars;
  const cutoff = bars.length ? Date.parse(bars[bars.length - 1].date) - (days - 1) * 86400000 : 0;
  const plotted = useMemo(() => {
    let streak = 0;
    return bars.map((bar, i) => {
      const sign = i < lag ? 0 : Math.sign(bar.close - bars[i - lag].close);
      streak = sign === 0 ? 0 : Math.sign(streak) === sign ? streak + sign : sign;
      const window = bars.slice(Math.max(0, i - bollPeriod + 1), i + 1);
      const mid = window.reduce((sum, point) => sum + point.close, 0) / window.length;
      const span = sigma * Math.sqrt(window.reduce((sum, point) => sum + (point.close - mid) ** 2, 0) / window.length);
      const previous = bars[i - 1]?.close;
      const priorVolumes = bars.slice(Math.max(i - 20, 0), i).flatMap(b => b.volume == null ? [] : [b.volume]);
      const meanVolume = priorVolumes.length === 20 ? priorVolumes.reduce((sum, v) => sum + v, 0) / 20 : null;
      const ma = maPeriod && i+1 >= maPeriod ? bars.slice(i+1-maPeriod,i+1).reduce((sum,p)=>sum+p.close,0)/maPeriod : null;
      return { ...bar, ma, changePct: previous ? 100 * (bar.close / previous - 1) : null,
        relativeVolume: meanVolume && bar.volume != null ? bar.volume / meanVolume : null, mid: i >= bollPeriod - 1 ? mid : null, upper: i >= bollPeriod - 1 ? mid + span : null, lower: i >= bollPeriod - 1 ? mid - span : null, streak };
    }).filter(row => Date.parse(row.date) >= cutoff);
  }, [bars, cutoff, maPeriod, bollPeriod, sigma, lag]);
  const drawdown = useMemo(() => {
    let peak = 0;
    return plotted.map(bar => {
      peak = Math.max(peak, bar.close);
      return { label: bar.date, time: Date.parse(bar.date), value: peak > 0 ? 100 * (bar.close / peak - 1) : 0 };
    });
  }, [plotted]);
  const latest = plotted.at(-1);
  const first = plotted[0];
  const last = bars[bars.length - 1];
  const low = bars.length ? Math.min(...plotted.map((bar) => bar.low)) : null;
  const high = bars.length ? Math.max(...plotted.map((bar) => bar.high)) : null;
  const yieldChart = supplied?.unit === '%';
  const change = first && last && first.close ? (yieldChart ? last.close - first.close : (last.close - first.close) / first.close) * 100 : null;
  const rising = change !== null && change >= 0;
  const periodLabels: Record<Period, string> = zh ? { daily: '日线', weekly: '周线', monthly: '月线' } : { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

  return <div className="space-y-2 pb-4 sm:space-y-5 sm:pb-8">
    <header className="rounded-2xl border border-border bg-card px-2.5 py-2.5 sm:px-7 sm:py-6">
      {!embedded && <Link to="/" className="inline-flex min-h-10 items-center gap-2 text-xs text-secondary-text hover:text-foreground"><ArrowLeft className="h-4 w-4" />{zh ? '返回股票工作台' : 'Back to stock workspace'}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-2 sm:mt-3 sm:gap-4">
        <div><h1 className="text-xl font-semibold sm:mt-2 text-foreground sm:text-3xl">{supplied?.name || history?.stockName || quote?.stockName || stockCode}</h1><p className="mt-1 text-xs text-secondary-text">{stockCode}{bars.length ? ` · ${bars[0].date} – ${last?.date} · ${bars.length} ${zh ? '根' : 'bars'}` : ''}{history?.source ? ` · ${history.source}` : ''}</p></div>
        {supplied ? <div className="text-right"><strong className="text-2xl tabular-nums">{numberText(latest?.close)} {supplied.unit}</strong><p className="text-xs text-secondary-text">{latest?.date} · {supplied.source}</p></div> : (<div className="text-left sm:text-right"><p className="text-2xl font-semibold tabular-nums text-foreground">{numberText(quote?.currentPrice || last?.close)}</p><p className={`mt-1 text-sm tabular-nums ${typeof quote?.changePercent === 'number' ? ((quote.changePercent >= 0) === redUp ? 'text-red-500' : 'text-emerald-500') : 'text-muted-text'}`}>{typeof quote?.changePercent === 'number' ? `${quote.changePercent >= 0 ? '+' : ''}${numberText(quote.changePercent)}%` : (quote ? (zh ? '上游未提供涨跌' : 'Change unavailable') : last ? (zh ? '最近一根日线收盘' : 'Last available close') : (zh ? '最新报价暂缺' : 'Quote unavailable'))}</p><p className="mt-1 text-[11px] text-muted-text">{quote?.updateTime ? `${zh ? '报价时间' : 'Quote time'} ${quoteTimeText(quote.updateTime, language)}` : (quote ? (zh ? '上游未提供报价时间' : 'Provider did not supply a quote time') : (last?.date || ''))}</p></div>)}
      </div>
    </header>

    <section className="overflow-hidden rounded-2xl border border-border bg-card" aria-label={zh ? '价格图表' : 'Price chart'}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-2.5 py-2 sm:px-6 sm:py-4">
        <div><h2 className="text-sm font-semibold text-foreground">{zh ? '价格与成交量' : 'Price and volume'}</h2></div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label={zh ? 'K 线周期' : 'Bar period'}>{(['daily', 'weekly', 'monthly'] as const).map((value) => <button key={value} type="button" onClick={() => setPeriod(value)} aria-pressed={period === value} className={`min-h-9 rounded-md px-3 text-xs ${period === value ? 'bg-[hsl(var(--primary)/0.13)] text-[hsl(var(--primary))]' : 'text-secondary-text hover:bg-hover'}`}>{periodLabels[value]}</button>)}</div>
          {!supplied && <button type="button" onClick={() => { setQuoteReload(value => value + 1); void load(); }} aria-label={zh ? '刷新行情' : 'Refresh prices'} className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-secondary-text hover:bg-hover hover:text-foreground"><RefreshCw className="h-4 w-4" /></button>}
        </div>
      </div>
      <div className="flex flex-wrap gap-1 border-b border-border/70 px-2.5 py-1 sm:px-6 sm:py-3" role="group" aria-label={zh ? '历史范围' : 'History range'}>{WINDOWS.map((value) => <button key={value} type="button" onClick={() => setDays(value)} aria-pressed={days === value} className={`min-h-9 rounded-lg px-3 text-xs ${days === value ? 'bg-hover font-semibold text-foreground' : 'text-secondary-text hover:bg-hover'}`}>{value}{zh ? '天' : 'd'}</button>)}</div>
      {!supplied && quote?.source && <p className="px-2.5 pt-2 text-[11px] leading-5 text-secondary-text sm:px-6">{zh ? '报价来源' : 'Quote source'}：{({ yahoo_chart: 'Yahoo Finance', yfinance: 'Yahoo Finance', stooq: 'Stooq' } as Record<string,string>)[quote.source] ?? quote.source}{zh ? ' · 供应商报价可能延迟' : ' · provider quotes may be delayed'}</p>}
      {(error || quoteUnavailable) && <p role="status" className="mx-2.5 mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-xs text-foreground sm:mx-6">{error || (quote ? (zh ? '刷新失败，保留上一次报价。' : 'Refresh failed; keeping the last quote.') : (zh ? '最新报价暂缺，可刷新重试。历史 K 线独立查询。' : 'Latest quote unavailable. Retry with Refresh. Price history loads separately.'))} <Link to={`/data?symbol=${encodeURIComponent(stockCode)}#quote-check`} className="ml-1 font-medium underline">{zh ? '检查数据' : 'Check data'}</Link></p>}

      <details className="border-b border-border/70 px-2.5 sm:px-6">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">{zh ? '图型与指标设置' : 'Chart and indicators'} <span className="text-xs text-secondary-text">{candles ? (zh ? '蜡烛图' : 'Candles') : (zh ? '折线' : 'Line')}{maPeriod ? ` · MA${maPeriod}` : ''}{bands ? ' · BOLL' : ''}{nine ? (zh ? ' · 九转' : ' · Nine-count') : ''}</span></summary>
        <div className="flex flex-wrap gap-x-4 px-1 text-sm">
        <label className="flex min-h-11 items-center gap-2">{zh ? '图型' : 'Chart'}<select aria-label={zh ? '图型' : 'Chart type'} className="rounded border border-border bg-card p-1" value={candles ? 'candles' : 'line'} onChange={e => { setCandles(e.target.value === 'candles'); localStorage.setItem('price.chart.type', e.target.value); }}><option value="candles">{zh ? '蜡烛图' : 'Candles'}</option><option value="line">{zh ? '收盘折线' : 'Close line'}</option></select></label>
        <label className="flex min-h-11 items-center gap-2">{zh ? '涨跌色' : 'Palette'}<select aria-label={zh ? '涨跌色' : 'Palette'} className="rounded border border-border bg-card p-1" value={redUp ? 'red-up' : 'green-up'} onChange={e => { setRedUp(e.target.value === 'red-up'); localStorage.setItem('price.chart.palette', e.target.value); }}><option value="red-up">{zh ? '红涨绿跌' : 'Red up'}</option><option value="green-up">{zh ? '绿涨红跌' : 'Green up'}</option></select></label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={bands} onChange={e => {setBands(e.target.checked);localStorage.setItem('chart.boll',e.target.checked?'on':'off');}} />BOLL</label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={nine} onChange={e => {setNine(e.target.checked);localStorage.setItem('chart.nine',e.target.checked?'on':'off');}} />{zh ? '神奇九转' : 'Nine-count setup'}</label>
        {([
          ['MA',maPeriod,[0,5,10,20,30,60],setMaPeriod,'chart.ma'],
          [zh?'BOLL 周期':'BOLL period',bollPeriod,[10,20,30],setBollPeriod,'chart.boll.period'],
          ['BOLL σ',sigma,[1,1.5,2,2.5,3],setSigma,'chart.boll.sigma'],
          [zh?'九转比较间隔':'Setup lookback',lag,[3,4,5],setLag,'chart.nine.lag'],
        ] as const).map(([label,value,options,update,key])=><label key={key} className="flex items-center gap-1 py-2 text-xs">{label}<select aria-label={label} value={value} onChange={e=>{update(Number(e.target.value));localStorage.setItem(key,e.target.value);}} className="rounded border border-border bg-card p-1">{options.map(n=><option key={n} value={n}>{n || (zh?'关闭':'Off')}</option>)}</select></label>)}
      </div>
      </details>
      {!loading && bars.length > 0 && bars.length < Math.max(maPeriod, bands ? bollPeriod : 0, nine ? lag + 9 : 0) && <p className="px-5 py-2 text-xs text-secondary-text">{zh ? `当前有 ${bars.length} 根${periodLabels[period]}。MA 需 ${maPeriod} 根，BOLL 需 ${bollPeriod} 根，九转至少需 ${lag+9} 根。可缩短周期或切换到日线。` : `Available bars: ${bars.length}. MA needs ${maPeriod}, bands ${bollPeriod}, and setup ${lag+9}. Use a shorter period or daily bars.`}</p>}
      {loading ? <div className="flex h-52 sm:h-[330px] items-center justify-center text-sm text-secondary-text">{zh ? '正在加载行情…' : 'Loading prices…'}</div> : bars.length === 0 ? <div className="flex h-52 sm:h-[330px] items-center justify-center text-sm text-secondary-text">{zh ? '所选周期暂无可用历史行情' : 'No historical prices for this period'}</div> : <div className="w-full px-1 py-2.5 sm:px-5 sm:py-5" role="img" aria-label={zh ? `${stockCode} ${periodLabels[period]}收盘价走势，${plotted.length} 个数据点` : `${stockCode} ${periodLabels[period]} closing price trend, ${plotted.length} data points`}>
        <PriceTerminal bars={plotted} candles={candles} redUp={redUp} bands={bands} maPeriod={maPeriod} nine={nine} zh={zh} />
      </div>}
      <div className="grid grid-cols-2 gap-3 border-t border-border/70 px-2.5 py-2.5 sm:grid-cols-4 sm:px-6">
        <div><p className="text-xs text-muted-text">{zh ? '区间起点' : 'Start close'}</p><p className="mt-1 text-base font-semibold tabular-nums text-foreground">{numberText(first?.close)}</p></div>
        <div><p className="text-xs text-muted-text">{zh ? '区间终点' : 'End close'}</p><p className="mt-1 text-base font-semibold tabular-nums text-foreground">{numberText(last?.close)}</p></div>
        <div><p className="text-xs text-muted-text">{zh ? '区间高 / 低' : 'High / low'}</p><p className="mt-1 text-base font-semibold tabular-nums text-foreground">{numberText(high)} / {numberText(low)}</p></div>
        <div><p className="text-xs text-muted-text">{zh ? '区间变化' : 'Period change'}</p><p className={`mt-1 flex items-center gap-1 text-base font-semibold tabular-nums ${change === null ? 'text-foreground' : rising === redUp ? 'text-red-500' : 'text-emerald-500'}`}>{change === null ? null : rising ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}{change === null ? '—' : `${change >= 0 ? '+' : ''}${numberText(change)}${yieldChart ? ' bp' : '%'}`}</p></div>
      </div>
    </section>
  {plotted.length > 0 && !loading && <details className="rounded-2xl border border-border bg-card p-2.5 sm:p-5">
      <summary className="cursor-pointer font-semibold">{zh ? '逐期行情与技术指标' : 'Price and indicator ledger'} · {plotted.length}</summary>
  {drawdown.length > 1 && !loading && <AnalyticFigure timeline title={zh ? '区间回撤' : 'Drawdown from closing peak'} unit="%" scope={zh ? `按所选周期收盘价计算，区间最深回撤 ${numberText(Math.min(...drawdown.map(row => row.value)))}%。回到 0% 表示收复区间收盘高点。` : 'Percentage below the running closing high over the selected observations.'} rows={drawdown} />}
  {latest?.mid && !loading ? <p className="rounded-xl border border-border bg-card px-5 py-3 text-sm leading-6 text-secondary-text">
    {zh ? `截至 ${latest.date}，收盘较 ${bollPeriod} 期均线${latest.close >= latest.mid ? '高' : '低'} ${numberText(Math.abs(latest.close / latest.mid - 1) * 100)}%。结合成交量检查这段偏离是否得到放量确认，并在不同周期核对趋势。` : `As of ${latest.date}, the close is ${numberText((latest.close / latest.mid - 1) * 100)}% relative to its ${bollPeriod}-bar average. Check volume and higher timeframes for confirmation.`}
  </p> : null}
      <div className="mt-4 max-h-96 overflow-auto"><table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
        <thead className="sticky top-0 bg-card"><tr>{(zh ? ['日期','开盘','最高','最低','收盘','涨跌 (%)','成交量','量 / 前20期均量','BOLL 上轨',`MA${bollPeriod} (BOLL)`,'BOLL 下轨','九转计数'] : ['Date','Open','High','Low','Close','Move (%)','Volume','Vol / prior 20','BOLL upper',`MA${bollPeriod} (BOLL)`,'BOLL lower','Setup count']).map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead>
        <tbody>{plotted.slice().reverse().map(bar => <tr className="border-t border-border" key={bar.date}><td className="px-3 py-2">{bar.date}</td>{[bar.open,bar.high,bar.low,bar.close,bar.changePct,bar.volume,bar.relativeVolume,bar.upper,bar.mid,bar.lower,bar.streak].map((v,i) => <td className="px-3 py-2" key={i}>{numberText(v)}</td>)}</tr>)}</tbody>
      </table></div></details>}
  </div>;
}
