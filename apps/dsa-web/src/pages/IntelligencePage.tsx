import apiClient from '../api';
import { chartCounts } from '../utils/chartCounts';
import AnalyticFigure from '../components/common/AnalyticFigure';
import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Clock3, Newspaper, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { intelligenceApi, type IntelligenceItem, type IntelligenceSource } from '../api/intelligence';
import { useUiLanguage } from '../contexts/UiLanguageContext';

const MARKETS = ['', 'cn', 'hk', 'us', 'global'] as const;

function safeArticleUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function formatTime(value: string | null, language: 'zh' | 'en'): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

type Brief = {key:string;kind:string;createdAt:string;entries:{title:string;source:string;url:string;summary?:string;official:boolean}[]};
function NewsInbox({zh}:{zh:boolean}) {
  const [items,setItems]=useState<Brief[]>([]);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const refresh=()=>apiClient.get<{items:Brief[]}>('/api/v1/intelligence/briefs',{signal:controller.signal}).then(({data})=>{setItems(data.items);setFailed(false);}).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    void refresh(); const timer=window.setInterval(refresh,60000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[]);
  const daily=items.find(i=>i.kind==='daily');
  const events=items.filter(i=>i.kind==='event').slice(0,5);
  return <section className="rounded-xl border border-border bg-card p-5"><h2 className="font-semibold">{zh?'每日重点与重大事件':'Daily brief and event alerts'}</h2>
    <p className="mt-1 text-xs text-secondary-text">{zh?'北京时间 08:30 后生成当天摘要。符合紧急规则的官方发布单独列出。':'Daily brief after 08:30 Shanghai time. Qualifying official events appear separately.'}</p>
    {failed && <p role="alert">{zh?'摘要暂时无法加载。':'Brief unavailable.'}</p>}
    {events.map(event=><p key={event.key} role="status" className="my-3 border-l-2 border-amber-500 pl-3"><a href={event.entries[0].url} target="_blank" rel="noreferrer">{zh?'重大事件':'Major event'} · {event.entries[0].title} ↗</a></p>)}
    {daily ? <details open><summary className="my-3 cursor-pointer text-sm">{daily.key.slice(6)} · {daily.entries.length} {zh?'条重点':'headlines'}</summary><ul className="divide-y divide-border">{daily.entries.map(item=><li key={item.url} className="py-2"><a className="text-sm hover:underline" href={item.url} target="_blank" rel="noreferrer">{item.title} ↗</a><p className="text-xs text-secondary-text">{item.source} · {item.official?(zh?'官方发布':'Official release'):(zh?'媒体报道，请核对原文':'Media report · check original')}</p>{item.summary && <p className="mt-1 text-sm text-secondary-text">{item.summary}</p>}</li>)}</ul></details> : !failed && <p className="mt-3 text-sm">{zh?'暂无每日摘要。':'No daily brief yet.'}</p>}</section>;
}

export default function IntelligencePage() {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const [market, setMarket] = useState('');
  const [draftQuery, setDraftQuery] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<IntelligenceItem[]>([]);
  const [sources, setSources] = useState<IntelligenceSource[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [itemResult, sourceResult] = await Promise.all([
        intelligenceApi.listItems({ market: market || undefined, query: query || undefined }),
        intelligenceApi.listSources(),
      ]);
      setItems(itemResult.items);
      setTotal(itemResult.total);
      setSources(sourceResult.items);
    } catch {
      setError(zh ? '资讯加载失败，请检查服务后重试。' : 'Could not load intelligence. Check the service and retry.');
    } finally {
      setLoading(false);
    }
  }, [market, query, zh]);

  useEffect(() => { void load(); }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      await intelligenceApi.fetchEnabled();
      await load();
    } catch {
      setError(zh ? '抓取失败。请检查资讯源状态。' : 'Fetch failed. Check source status.');
    } finally {
      setRefreshing(false);
    }
  };

  const marketNames: Record<string, string> = zh
    ? { '': '全部市场', cn: 'A 股', hk: '港股', us: '美股', global: '全球' }
    : { '': 'All markets', cn: 'China', hk: 'Hong Kong', us: 'US', global: 'Global' };

  return (
    <div className="intelligence-page min-h-[calc(100vh-2rem)] space-y-5 pb-8">
      <header className="rounded-2xl border border-border bg-card px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--primary))]">Intelligence / 资讯</p>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{zh ? '市场情报' : 'Market intelligence'}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-secondary-text">{zh ? '汇集已配置资讯源的原始消息。时间与来源直接展示，分析结论请进入股票工作台。' : 'Read items from configured sources with their original timestamps and attribution. Open the stock workspace for analysis.'}</p>
          </div>
          <button type="button" onClick={() => void refresh()} disabled={refreshing || sources.length === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-elevated px-4 text-sm font-medium text-foreground transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--primary))] disabled:cursor-not-allowed disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />{zh ? '抓取并刷新' : 'Fetch and refresh'}
          </button>
        </div>
        <div className="mt-6 flex flex-wrap gap-3 border-t border-border/70 pt-4 text-xs text-secondary-text">
          <span className="inline-flex items-center gap-1.5"><Newspaper className="h-3.5 w-3.5" />{zh ? `消息 ${total} 条` : `${total} items`}</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />{zh ? `已启用资讯源 ${sources.filter((source) => source.enabled).length} 个` : `${sources.filter((source) => source.enabled).length} active sources`}</span>
          <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{zh ? '按来源发布时间排序；缺失时显示抓取时间' : 'Ordered by publication time; fetch time is shown when unavailable'}</span>
        </div>
      </header>
      <NewsInbox zh={zh} />



      {error && <div role="alert" className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-foreground">{error}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card" aria-label={zh ? '资讯列表' : 'Intelligence feed'}>
          <div className="border-b border-border/70 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex max-w-full gap-1.5 overflow-x-auto whitespace-nowrap" role="group" aria-label={zh ? '市场筛选' : 'Market filter'}>
                {MARKETS.map((value) => <button key={value || 'all'} type="button" onClick={() => setMarket(value)} aria-pressed={market === value} className={`min-h-10 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors ${market === value ? 'bg-[hsl(var(--primary)/0.13)] text-[hsl(var(--primary))]' : 'text-secondary-text hover:bg-hover hover:text-foreground'}`}>{marketNames[value]}</button>)}
              </div>
              <form onSubmit={(event) => { event.preventDefault(); setQuery(draftQuery.trim()); }} className="flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3">
                <Search className="h-4 w-4 text-muted-text" />
                <input aria-label={zh ? '搜索资讯' : 'Search intelligence'} value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder={zh ? '搜索标题或内容' : 'Search feed'} className="w-36 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-text sm:w-44" />
              </form>
            </div>
          </div>
          {loading ? <p className="px-5 py-12 text-sm text-secondary-text">{zh ? '正在加载资讯…' : 'Loading intelligence…'}</p> : items.length === 0 ? (
            <div className="px-5 py-14 text-center"><Newspaper className="mx-auto h-7 w-7 text-muted-text" /><p className="mt-4 font-medium text-foreground">{zh ? '暂无匹配消息' : 'No matching items'}</p><p className="mt-2 text-sm text-secondary-text">{sources.length === 0 ? (zh ? '在“系统 → 接入与配置 → 新闻订阅”中添加来源，再回来刷新。' : 'Add a feed in System → Connections → News subscriptions, then refresh.') : (zh ? '试试其他市场或搜索词。' : 'Try another market or search term.')}</p></div>
          ) : <div className="divide-y divide-border/70">{items.map((item) => {
            const href = safeArticleUrl(item.url);
            return <article key={item.id} className="px-4 py-4 transition-colors hover:bg-hover/60 sm:px-5">
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-text"><span className="font-medium text-[hsl(var(--primary))]">{marketNames[item.market] || item.market.toUpperCase()}</span><span>{item.sourceName || item.source || (zh ? '未知来源' : 'Unknown source')}</span><span>{formatTime(item.publishedAt || item.fetchedAt, language)}</span>{!item.publishedAt && <span>{zh ? '抓取时间' : 'Fetch time'}</span>}</div>
              {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="group inline-flex items-start gap-2 text-[15px] font-semibold leading-6 text-foreground hover:text-[hsl(var(--primary))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--primary))]">{item.title}<ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-muted-text group-hover:text-[hsl(var(--primary))]" /></a> : <h2 className="text-[15px] font-semibold leading-6 text-foreground">{item.title}</h2>}
              {item.summary && <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-secondary-text">{item.summary}</p>}
            </article>;
          })}</div>}
        </section>

        <aside className="h-fit rounded-2xl border border-border bg-card p-5" aria-label={zh ? '资讯源状态' : 'Source status'}>
          <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">{zh ? '资讯源状态' : 'Source status'}</h2><span className="text-xs text-muted-text">{sources.length}</span></div>
          <p className="mt-2 text-xs leading-5 text-secondary-text">{zh ? '此处显示已配置源及最近抓取状态。抓取成功不代表重大消息已完整覆盖。' : 'Configured sources and latest fetch state. A successful fetch does not imply complete coverage.'}</p>
          <div className="mt-4 divide-y divide-border/70">{sources.length === 0 ? <p className="py-5 text-xs text-muted-text">{zh ? '尚未配置资讯源' : 'No sources configured'}</p> : sources.map((source) => <div key={source.id} className="py-3"><div className="flex items-start justify-between gap-2"><span className="min-w-0 text-sm font-medium text-foreground">{source.name}</span><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${source.enabled ? 'bg-emerald-400' : 'bg-muted-text'}`} aria-label={source.enabled ? (zh ? '已启用' : 'Enabled') : (zh ? '已停用' : 'Disabled')} /></div><p className="mt-1 text-[11px] text-muted-text">{source.market.toUpperCase()} · {source.sourceType.toUpperCase()} · {formatTime(source.lastFetchedAt, language)}</p>{source.lastStatus && <p className="mt-1 text-[11px] text-secondary-text">{source.lastStatus}</p>}</div>)}</div>
        </aside>
      </div>
      <details className="rounded-xl border border-border bg-card p-4"><summary className="min-h-8 cursor-pointer font-medium">{zh ? '来源和发布时间统计' : 'Source and publication statistics'}</summary>
        <div className="grid min-w-0 gap-x-4 lg:grid-cols-2">
        <AnalyticFigure title={zh ? '消息来自哪里' : 'Source mix'} unit={zh ? '条数' : 'Items'}
          scope={zh ? '当前筛选页按来源计数，最多展示八个。重大事件可在列表中核对原始公告和交叉报道。' : 'Top eight sources on this page. Cross-check major stories against original releases.'}
          rows={chartCounts(items.map(row => row.sourceName || row.source || (zh ? '未知' : 'Unknown'))).slice(0, 8)} />
        <AnalyticFigure timeline title={zh ? '消息发布节奏' : 'Publication activity'} unit={zh ? '本页累计条数' : 'Cumulative items'}
          scope={zh ? '按原始发布时间累计本页消息。陡升表示集中发布；缺失发布时间的消息仅在列表显示。' : 'Cumulative items on this page with known publication times. Steeper segments indicate clustered releases.'}
          rows={items.filter(row => row.publishedAt && Number.isFinite(Date.parse(row.publishedAt))).map(row => ({ label: row.publishedAt!, time: Date.parse(row.publishedAt!), value: 0 })).sort((a,b) => a.time - b.time).map((row,index) => ({ ...row, value: index + 1 }))} />
      </div></details>
    </div>
  );
}
