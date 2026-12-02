import {
  Activity, ArrowUpRight, Building2, CircuitBoard, ChartCandlestick, ChevronDown, Cpu, Play, Search,
  Factory, HeartPulse, MessageSquareText, ShoppingBag, Zap, type LucideIcon,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { screeningApi, type MarketThemeConstituents, type MarketThemeNews, type MarketThemePerformance as ThemePerformance } from '../../api/screening';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import { SCREENING_TEXT, screeningText } from '../../locales/screening';
import { Button } from '../common/Button';
import { HotspotCard, HotspotDetailPanel, HotspotGrid, HotspotPanel, HotspotStockRow, HotspotTimeline, HotspotTimelineEntry, hotspotStockActionClass } from './HotspotPanel';

const themeIcons: Record<string, LucideIcon> = {
  XLK: Cpu, XSD: CircuitBoard, XLF: Building2, XLE: Zap, XLV: HeartPulse, XLY: ShoppingBag,
  XLC: MessageSquareText, XLP: ShoppingBag, XLI: Factory, XLB: Factory, XLRE: Building2, XLU: Zap,
  '3067.HK': Cpu, '2820.HK': HeartPulse, '3110.HK': Building2, '2845.HK': Zap,
  '3119.HK': CircuitBoard, '2806.HK': ShoppingBag,
};
const marketLabels = {
  cn: ['A 股', 'A-shares'], hk: ['港股', 'HK'], us: ['美股', 'US'],
  jp: ['日股', 'Japan'], tw: ['台股', 'Taiwan'], kr: ['韩股', 'Korea'],
};

const stages = {
  leading: ['强势领先', 'Leading'],
  broadening: ['确认扩散', 'Broadening'],
  diverging: ['走势分化', 'Diverging'],
  cooling: ['降温', 'Cooling'],
  watch: ['观察中', 'Watching'],
};

type ThemeRow = ThemePerformance['items'][number];
const score = (value?: number | null) => value == null ? '—' : String(Math.round(value));

function Change({ value }: { value: number | null }) {
  if (value == null) return <span className="text-secondary-text">—</span>;
  const direction = value > 0 ? 'positive' : 'negative';
  return <span className="tabular-nums" style={{ color: value === 0 ? undefined : `hsl(var(--gauge-${direction}))` }}>
    {value > 0 ? '+' : ''}{value.toFixed(2)}%
  </span>;
}

function ThemeConstituents({ market, item, name, zh, onAnalyze }: {
  market: 'hk' | 'us'; item: ThemeRow; name: string; zh: boolean;
  onAnalyze: (code: string, name: string) => void;
}) {
  const { symbol, candidates = [] } = item;
  const copy = SCREENING_TEXT[zh ? 'zh' : 'en'];
  const quality = item.scoreStatus === 'available' && item.sampleCount === item.sampleSize ? copy.available
    : item.changePct != null || candidates.some(stock => stock.changePct != null) ? copy.partial : copy.unavailable;
  const timeline = item.activityTimeline ?? (item.stage && item.heatScore != null && item.timeline?.[0]
    ? [{ date: item.timeline[0].date, event: 'current' as const, heatScore: item.heatScore,
        stage: item.stage, upCount: 0, pricedCount: 0 }]
    : []);
  const [news, setNews] = useState<MarketThemeNews>();
  const [searching, setSearching] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [disclosure, setDisclosure] = useState<MarketThemeConstituents>();
  const [disclosureBusy, setDisclosureBusy] = useState(false);
  const [disclosureError, setDisclosureError] = useState(false);
  const newsRequest = useRef<AbortController | null>(null);
  const disclosureRequest = useRef<AbortController | null>(null);

  useEffect(() => () => {
    newsRequest.current?.abort();
    disclosureRequest.current?.abort();
  }, []);

  async function searchNews() {
    const controller = new AbortController();
    newsRequest.current = controller;
    setSearching(true);
    try {
      const result = await screeningApi.getThemeNews(market, symbol, controller.signal);
      if (!controller.signal.aborted) setNews(result);
    } catch {
      if (!controller.signal.aborted) setNews({ status: 'unavailable', routes: [] });
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  async function openDisclosure() {
    const controller = new AbortController();
    disclosureRequest.current = controller;
    setDisclosureBusy(true);
    try {
      const result = await screeningApi.getThemeConstituents(market, symbol, controller.signal, false, true);
      if (!controller.signal.aborted) {
        if (result.status === 'unavailable' || !result.items.length || !result.fullDisclosure) setDisclosureError(true);
        else setDisclosure(result);
      }
    } catch {
      if (!controller.signal.aborted) setDisclosureError(true);
    } finally {
      if (!controller.signal.aborted) setDisclosureBusy(false);
    }
  }

  return <HotspotDetailPanel title={name}
    description={<p>
      {zh ? '热度' : 'Heat'} <strong>{score(item.heatScore)}{item.heatScore != null && ' / 100'}</strong>
      {item.stage && ` · ${stages[item.stage][zh ? 0 : 1]}`}
      {' · '}{zh ? '代表 ETF' : 'ETF'} <span className="font-mono">{symbol}</span>
    </p>}
    actions={<><Button size="sm" variant="secondary" className="h-auto min-h-11 whitespace-nowrap text-xs"
      isLoading={searching} loadingText={zh ? '搜索中…' : 'Searching…'} onClick={() => void searchNews()}>
      <Search className="size-3.5 shrink-0" aria-hidden="true" />{zh ? '搜索最新消息' : 'Search latest news'}
    </Button>
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${quality === copy.available ? 'bg-primary/10 text-primary' : 'bg-warning/10 text-warning'}`}>
      {copy.quality} {quality}
    </span>
    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{copy.themeStocks} {candidates.length}</span>
    </>}>
    <section>
      <h4 className="mb-2 text-xs font-semibold text-secondary-text">
        {copy.themeStocks}
      </h4>
      {candidates.length ? <ul className="grid min-w-0 gap-2 @min-[38rem]:grid-cols-2">
        {(showAll ? candidates : candidates.slice(0, 4)).map(stock => {
          const stockName = (zh && stock.nameZh) || stock.name;
          return <HotspotStockRow key={stock.symbol} name={stockName} code={stock.symbol}
            badge={stock.role ? copy[stock.role === 'watch' ? 'watching' : stock.role]
              : stock.changePct == null ? copy.noQuote : (zh ? '待评估' : 'Unrated')} metrics={<>
              <span>{zh ? '涨跌幅' : 'Change'} {stock.changePct == null ? copy.noQuote : <Change value={stock.changePct} />}</span>
              {stock.heatScore != null && <span>{zh ? '热度' : 'Heat'} <strong className="font-semibold text-foreground">{score(stock.heatScore)}</strong></span>}
            </>} actions={<>
              <button type="button" className={`${hotspotStockActionClass} font-bold`}
                aria-label={screeningText(zh ? 'zh' : 'en', 'analyzeStock', { name: stockName })}
                onClick={() => onAnalyze(stock.symbol, stockName)}>
                <Play className="size-4 shrink-0 fill-current" aria-hidden="true" />{zh ? '分析' : 'Analyze'}
              </button>
              <Link className={`${hotspotStockActionClass} !text-secondary-text hover:!text-primary`} to={`/stocks/${encodeURIComponent(stock.symbol)}`}>
                <ChartCandlestick className="size-4 shrink-0" aria-hidden="true" />{zh ? '看走势' : 'View chart'}
              </Link>
              <Link className={`${hotspotStockActionClass} !text-secondary-text hover:!text-primary`}
                to={`/chat?${new URLSearchParams({ stock: stock.symbol, name: stockName, draft: 'stock' })}`}>
                <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />{zh ? '问股' : 'Ask stock'}
              </Link>
            </>} />;
        })}
      </ul> : <p className="text-xs leading-5 text-secondary-text">
        {item.sameMarketCount === 0
          ? (zh ? '这只 ETF 的已识别持仓中没有本市场上市的股票。' : 'No recognized holdings are listed in this market.')
          : (zh ? '上次刷新未取得候选股。可手动刷新热点题材。' : 'No candidates were available at the last refresh. Refresh hotspots to try again.')}
      </p>}
      {candidates.length > 4 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}
        className="flex min-h-11 items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
        <ChevronDown className={`size-4 ${showAll ? 'rotate-180' : ''}`} aria-hidden="true" />
        {showAll ? (zh ? '收起候选股' : 'Show fewer stocks') : (zh ? '查看更多候选股' : 'See more stocks')}
      </button>}
    </section>
    <HotspotTimeline title={copy.timeline}>
      {timeline.map(entry => entry.event === 'current'
        ? <HotspotTimelineEntry key={entry.date} date={entry.date} title={copy.currentActivity}>
          {zh ? `${stages[entry.stage][0]}，热度 ${score(entry.heatScore)}。` : `${stages[entry.stage][1]}, heat ${score(entry.heatScore)}.`}
          {entry.pricedCount > 0 && (zh ? ` ${entry.pricedCount} 只有行情的概念股中，${entry.upCount} 只上涨。`
            : ` ${entry.upCount} of ${entry.pricedCount} holdings with prices rose.`)}
        </HotspotTimelineEntry>
        : <HotspotTimelineEntry key={entry.date} date={entry.date}
          title={entry.event === 'outperformed' ? (zh ? '相对大盘走强' : 'Outperformed the market') : (zh ? '相对大盘走弱' : 'Underperformed the market')}>
          {zh ? `与大盘涨跌差 ${entry.relativePct.toFixed(2)} 个百分点。` : `${entry.relativePct.toFixed(2)} pp vs. the market.`}
        </HotspotTimelineEntry>)}
      {news?.routes.map(event => <HotspotTimelineEntry key={event.url}
        date={`${event.date || (zh ? '日期待确认' : 'Date unconfirmed')} · ${event.source}`}
        title={<a href={event.url} target="_blank" rel="noreferrer" className="hover:underline">{event.title}</a>} />)}
      {!timeline.length && !news?.routes.length && <p className="text-xs leading-5 text-secondary-text">
        {zh ? '暂无可确认的题材动态。' : 'No confirmed theme activity yet.'}
      </p>}
      {news?.status === 'unavailable' && <p role="status" className="text-xs text-secondary-text">
        {zh ? '新闻搜索源暂不可用，可在接入与配置检查。' : 'News search is unavailable. Check integrations.'}
      </p>}
      {news?.status === 'no_results' && <p role="status" className="text-xs text-secondary-text">
        {zh ? '暂无匹配的新闻。' : 'No matching news.'}
      </p>}
    </HotspotTimeline>
    <details className="rounded-lg border border-border px-3 text-xs text-secondary-text">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">{zh ? '数据与评分' : 'Data and score'}</summary>
      <div className="space-y-2 pb-3 leading-5">
        <p>{zh ? `热度由相对趋势（35%）、持续性（25%）、成交活跃度（20%）和成分股上涨广度（20%）组成。上涨广度最多使用 10 只本市场高权重成分股。`
          : 'Heat combines relative trend (35%), persistence (25%), volume (20%) and breadth (20%). Breadth uses up to 10 top-weighted local holdings.'}</p>
        {item.scoreStatus === 'partial' && <p>{zh ? '广度行情不足，本次评分按前三项重新折算。' : 'Breadth is unavailable. The other three factors are rescaled.'}</p>}
        {item.sampleSize ? <p>{zh ? `广度行情覆盖 ${item.sampleCount ?? 0}/${item.sampleSize} 只。`
          : `Breadth prices available for ${item.sampleCount ?? 0}/${item.sampleSize} stocks.`}</p> : null}
        {item.listedCount != null && <p>
          {zh ? `披露中已识别 ${item.listedCount} 只股票，其中本市场 ${item.sameMarketCount ?? 0} 只。`
            : `${item.listedCount} recognized stocks, ${item.sameMarketCount ?? 0} listed locally.`}
          {item.holdingsSourceUrl && <a className="ml-1 inline-flex items-center gap-1 text-primary hover:underline"
            href={item.holdingsSourceUrl} target="_blank" rel="noreferrer">{item.holdingsSource}
            <ArrowUpRight className="size-3" aria-hidden="true" /></a>}
          {item.holdingsAsOf && <span className="ml-1">{item.holdingsAsOf}</span>}
        </p>}
        {item.fullDisclosure && !disclosure && !disclosureError && <Button size="sm" variant="secondary"
          className="min-h-11 text-xs" isLoading={disclosureBusy} onClick={() => void openDisclosure()}>
          {zh ? '查看持仓名单' : 'View holdings'}
        </Button>}
        {disclosureError && <p role="status">{zh ? '当前没有缓存的完整名单，可打开发行商披露。' : 'The full list is not cached. See the issuer disclosure.'}</p>}
        {disclosure && <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-card"><tr><th scope="col" className="py-2">{zh ? '股票' : 'Stock'}</th>
              <th scope="col" className="px-2">{zh ? '市场' : 'Market'}</th><th scope="col" className="text-right">{zh ? '权重' : 'Weight'}</th></tr></thead>
            <tbody>{disclosure.items.map(stock => {
              const named = candidates.find(candidate => candidate.symbol === stock.symbol) ?? stock;
              return <tr key={stock.symbol} className="border-t border-border">
              <td className="break-words py-2">{(zh && named.nameZh) || named.name}<span className="block text-secondary-text">{stock.symbol}</span></td>
              <td className="px-2">{marketLabels[stock.market][zh ? 0 : 1]}</td>
              <td className="text-right tabular-nums">{stock.weightPct.toFixed(2)}%</td>
            </tr>;
            })}</tbody>
          </table>
        </div>}
      </div>
    </details>
  </HotspotDetailPanel>;
}

export function MarketThemePerformance({ market, open, onToggle, onAnalyze, selected, onSelect }: {
  market: 'hk' | 'us'; open: boolean; onToggle: () => void; onAnalyze: (code: string, name: string) => void;
  selected?: string; onSelect: (symbol?: string) => void;
}) {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const copy = SCREENING_TEXT[language];
  const cacheKey = `dsa.theme-hotspots.${market}`;
  const [data, setData] = useState<ThemePerformance | undefined>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as ThemePerformance | null;
      return saved?.market === market && Array.isArray(saved.items) ? saved : undefined;
    } catch { return undefined; }
  });
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);

  const load = useCallback(async (refresh: boolean) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const result = await screeningApi.getThemePerformance(market, controller.signal, refresh);
      if (!controller.signal.aborted) {
        if (result.items.length) {
          setData(current => !result.asOf && current?.asOf ? current : result);
          if (result.asOf) {
            try { localStorage.setItem(cacheKey, JSON.stringify(result)); } catch { /* Optional local cache. */ }
          }
        }
        setFailed(result.refreshFailed);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [cacheKey, market]);

  const hasReadCache = useRef(false);
  useEffect(() => {
    if (!open || hasReadCache.current || data) return;
    let active = true;
    queueMicrotask(() => {
      if (!active || hasReadCache.current) return;
      hasReadCache.current = true;
      void load(false);
    });
    return () => { active = false; };
  }, [open, load, data]);
  useEffect(() => () => pending.current?.abort(), []);

  const available = data?.items.filter(item => item.changePct != null || item.fiveSessionPct != null).length ?? 0;
  const rows = data?.items ?? [];
  const count = rows.length ? (zh ? `（${rows.length}）` : ` (${rows.length})`) : '';

  return <HotspotPanel title={screeningText(language, open ? 'collapseHotspots' : 'expandHotspots', { count })}
    open={open} onToggle={onToggle}
    onRefresh={() => { hasReadCache.current = true; void load(true); }} refreshLabel={copy.refreshHotspots} refreshingLabel={copy.refreshing} busy={busy}>
    {data?.asOf && <p className="text-xs leading-5 text-secondary-text">
      {zh ? '日线' : 'Daily bars'} {data.asOf} · {zh ? '对比' : 'vs'} {data.benchmark} · Yahoo Finance
    </p>}
    {failed && <p role="status" className="text-xs text-warning">{available
      ? (zh ? '刷新失败，仍显示上次成功的行情。' : 'Refresh failed. Showing the last successful prices.')
      : (zh ? '暂未取得板块行情，仍可查看成分股。' : 'Theme prices are unavailable. Holdings can still be opened.')}</p>}
    {!rows.length && !failed && <p role="status" className="py-2 text-xs text-secondary-text">{busy
      ? (zh ? '读取中…' : 'Loading…')
      : (zh ? '暂无结果。点「刷新热点题材」获取本市场热点。' : 'No saved results. Select Refresh hotspots to load them.')}</p>}
    {rows.length > 0 && <HotspotGrid>
      {rows.map((item, index) => {
        const name = zh ? item.nameZh : item.nameEn;
        const active = selected === item.symbol;
        return <Fragment key={item.symbol}>
          <HotspotCard name={name} index={index} icon={themeIcons[item.symbol] ?? Activity}
            badge={{ label: item.stage ? stages[item.stage][zh ? 0 : 1] : (zh ? '数据不足' : 'Insufficient data'),
              className: 'bg-primary/10 text-primary' }}
            value={<span aria-label={zh ? `热度 ${score(item.heatScore)}` : `Heat ${score(item.heatScore)}`}>{score(item.heatScore)}</span>}
            selected={active} onSelect={() => onSelect(active ? undefined : item.symbol)}>
            <span>{zh ? '涨跌幅' : 'Change'} <strong className="font-semibold text-foreground"><Change value={item.changePct} /></strong>
              {item.scoreStatus === 'partial' && <span className="text-warning"> · {zh ? '部分数据' : 'Partial coverage'}</span>}
            </span>
            <span>{zh ? '趋势' : 'Trend'} <strong className="font-semibold text-foreground">{score(item.trendScore)}</strong>
              {' · '}{zh ? '持续' : 'Persistence'} <strong className="font-semibold text-foreground">{score(item.persistenceScore)}</strong></span>
            <span>{zh ? `行情覆盖 ${item.sampleCount ?? 0} 只` : `${item.sampleCount ?? 0} stocks with prices`}
              {!!item.leaders?.length && (zh ? ' · 领涨 ' : ' · Leaders ')}
              {item.leaders?.map(stock => (zh && stock.nameZh) || stock.name).join(zh ? '、' : ', ')}</span>
          </HotspotCard>
          {active && <ThemeConstituents key={data?.fetchedAt} market={market} item={item} name={name} zh={zh} onAnalyze={onAnalyze} />}
        </Fragment>;
      })}
    </HotspotGrid>}
    {data?.fetchedAt && <p className="text-xs leading-5 text-secondary-text">
      {zh ? '更新于' : 'Updated'} {new Date(data.fetchedAt).toLocaleString(zh ? 'zh-CN' : 'en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
      {(data.cacheUsed || !busy) && (zh ? ' · 上次刷新' : ' · Last refresh')}
    </p>}
  </HotspotPanel>;
}
