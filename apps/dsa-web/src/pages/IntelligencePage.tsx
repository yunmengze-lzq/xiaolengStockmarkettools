import { Link } from 'react-router-dom';
import apiClient from '../api';
import { chartCounts } from '../utils/chartCounts';
import AnalyticFigure from '../components/common/AnalyticFigure';
import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, ChartNoAxesCombined, ChevronDown, Languages, Newspaper, Radio, RefreshCw, Search } from 'lucide-react';
import { intelligenceApi, type IntelligenceItem, type IntelligenceSource } from '../api/intelligence';
import { getParsedApiError } from '../api/error';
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

type NewsText = { id?: number; title: string; summary?: string | null; url: string };

function ArticleText({ item, zh }: { item: NewsText; zh: boolean }) {
  const [translation, setTranslation] = useState<{ title: string; summary: string }>();
  const [showOriginal, setShowOriginal] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState('');
  const href = safeArticleUrl(item.url);
  const title = zh && !showOriginal && translation ? translation.title : item.title;
  const summary = zh && !showOriginal && translation ? translation.summary || item.summary : item.summary;
  const canTranslate = zh && item.id !== undefined && /[a-z]{2,}.*[a-z]{2,}/i.test(item.title) && !/[\u3400-\u9fff]/.test(item.title);

  async function toggleTranslation() {
    if (translation) {
      setShowOriginal(value => !value);
      return;
    }
    if (item.id === undefined || translating) return;
    setTranslationError('');
    setTranslating(true);
    try {
      setTranslation(await intelligenceApi.translateItem(item.id));
    } catch (error) {
      const { code, rawMessage } = getParsedApiError(error);
      setTranslationError(code === 'translation_quota' || rawMessage === 'translation_quota' ? '翻译服务已达到额度，仍可阅读原文。' : '翻译服务暂不可用，仍可阅读原文。');
    } finally {
      setTranslating(false);
    }
  }

  return <>
    {href ? <a href={href} target="_blank" rel="noopener noreferrer"
      className="group inline-flex items-start gap-1.5 text-[15px] font-semibold leading-6 text-foreground [overflow-wrap:anywhere] hover:text-primary">
      {title}<ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-muted-text" />
    </a> : <h2 className="text-[15px] font-semibold leading-6 [overflow-wrap:anywhere]">{title}</h2>}
    {summary && <p className="mt-1 line-clamp-3 text-sm leading-6 text-secondary-text [overflow-wrap:anywhere]">
      {zh && translation && !showOriginal && !translation.summary && <span className="mr-1 text-xs">原文摘要</span>}{summary}
    </p>}
    {canTranslate && <button type="button" disabled={translating} onClick={() => void toggleTranslation()}
      title={!translation ? '使用独立翻译服务' : undefined}
      className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary hover:underline disabled:opacity-60">
      <Languages className="h-3.5 w-3.5" aria-hidden="true" />
      {translating ? '翻译中…' : translation && !showOriginal ? '显示原文' : '译成中文'}
    </button>}
    {translationError && <p role="alert" className="text-xs text-secondary-text">{translationError}</p>}
  </>;
}

type Brief = { key: string; kind: string; entries: (NewsText & { source: string; official: boolean })[] };

function NewsInbox({ zh }: { zh: boolean }) {
  const [items, setItems] = useState<Brief[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => apiClient.get<{items: Brief[]}>('/api/v1/intelligence/briefs', { signal: controller.signal })
      .then(({ data }) => { setItems(data.items); setFailed(false); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  const daily = items.find(item => item.kind === 'daily');
  const events = items.filter(item => item.kind === 'event' && item.entries.length).slice(0, 5);
  return <>
    {events.length > 0 && <section className="rounded-xl border border-warning/40 bg-card px-3 sm:px-5">
      {events.map(({ key, entries: [event] }) => <article key={key} className="border-b border-border py-3 last:border-0">
        <p className="mb-1 text-xs font-semibold text-secondary-text">{zh ? '重大事件' : 'Major event'} · {event.source}</p>
        <ArticleText item={event} zh={zh} />
      </article>)}
    </section>}
    <details className="rounded-xl border border-border bg-card px-3 sm:px-5">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {zh ? '每日重点' : 'Daily brief'}{daily ? ` · ${daily.key.slice(6)}` : ''}
      </summary>
      {daily ? <ul className="divide-y divide-border">
        {daily.entries.map(item => <li key={item.url} className="py-3">
          <p className="mb-1 text-xs text-secondary-text">{item.source} · {item.official ? (zh ? '官方发布' : 'Official release') : (zh ? '媒体报道' : 'Media report')}</p>
          <ArticleText item={item} zh={zh} />
        </li>)}
      </ul> : <p className="pb-3 text-sm text-secondary-text">{failed ? (zh ? '摘要暂时无法加载。' : 'Brief unavailable.') : (zh ? '暂无每日摘要。' : 'No daily brief yet.')}</p>}
    </details>
  </>;
}

export default function IntelligencePage() {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  useEffect(() => {
    document.title = zh ? '市场资讯 · 小冷行情' : 'Market news · Xiaoleng Markets';
  }, [zh]);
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
        intelligenceApi.listSources().catch(() => ({ items: [], total: 0 })),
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
    <div className="intelligence-page mx-auto min-w-0 max-w-5xl space-y-3 pb-8 sm:space-y-4">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-1 py-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl"><Newspaper className="size-5 text-primary" aria-hidden="true" />{zh ? '市场资讯' : 'Market news'}</h1>
        <div className="flex items-center gap-2">
          <Link to="/data#news-check" className="inline-flex min-h-11 items-center gap-1.5 px-1 text-xs text-secondary-text hover:text-primary"><Radio className="size-4 text-primary" aria-hidden="true" />{zh ? '来源状态' : 'Source status'}</Link>
          <button type="button" onClick={() => void refresh()} disabled={refreshing || !sources.some(source => source.enabled)}
            className="btn-secondary text-sm">
            <span className="action-icon"><RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" /></span>{refreshing ? (zh ? '刷新中' : 'Refreshing') : (zh ? '刷新' : 'Refresh')}
          </button>
        </div>
      </header>
      <NewsInbox zh={zh} />

      {error && <div role="alert" className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-foreground">{error}</div>}

      <div>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card" aria-label={zh ? '资讯列表' : 'Intelligence feed'}>
          <div className="border-b border-border/70 px-3 py-2.5 sm:px-5 sm:py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex max-w-full gap-1.5 overflow-x-auto whitespace-nowrap" role="group" aria-label={zh ? '市场筛选' : 'Market filter'}>
                {MARKETS.map((value) => <button key={value || 'all'} type="button" onClick={() => setMarket(value)} aria-pressed={market === value} className={`min-h-10 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors ${market === value ? 'bg-[hsl(var(--primary)/0.13)] text-[hsl(var(--primary))]' : 'text-secondary-text hover:bg-hover hover:text-foreground'}`}>{marketNames[value]}</button>)}
              </div>
              <form onSubmit={(event) => { event.preventDefault(); setQuery(draftQuery.trim()); }} className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 sm:w-auto">
                <Search className="h-4 w-4 text-muted-text" />
                <input aria-label={zh ? '搜索资讯' : 'Search intelligence'} value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder={zh ? '搜索标题或内容' : 'Search feed'} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-text sm:w-44" />
              </form>
            </div>
          </div>
          {loading ? <p className="px-5 py-12 text-sm text-secondary-text">{zh ? '正在加载资讯…' : 'Loading intelligence…'}</p> : items.length === 0 ? (
            <div className="px-5 py-14 text-center"><Newspaper className="mx-auto h-7 w-7 text-muted-text" /><p className="mt-4 font-medium text-foreground">{zh ? '暂无匹配消息' : 'No matching items'}</p><p className="mt-2 text-sm text-secondary-text">{sources.length === 0 ? (zh ? '在“系统 → 接入与配置 → 新闻订阅”中添加来源，再回来刷新。' : 'Add a feed in System → Connections → News subscriptions, then refresh.') : (zh ? '刷新资讯或查看来源状态。' : 'Refresh the feed or check source status.')}</p></div>
          ) : <div className="divide-y divide-border/70">{items.map(item =>
            <article key={item.id} className="px-3 py-3 sm:px-5 sm:py-4">
              <div className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-secondary-text">
                <span className="font-medium text-primary">{marketNames[item.market] || item.market.toUpperCase()}</span>
                <span className="[overflow-wrap:anywhere]">{item.sourceName || item.source || (zh ? '未知来源' : 'Unknown source')}</span>
                <span>{formatTime(item.publishedAt || item.fetchedAt, language)}{!item.publishedAt && (zh ? ' 抓取' : ' fetched')}</span>
              </div>
              <ArticleText key={item.title + (item.summary ?? '')} item={item} zh={zh} />
            </article>
          )}</div>}
        </section>


      </div>
      <details className="group rounded-xl border border-border bg-card px-3"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 text-sm font-medium"><ChartNoAxesCombined className="size-4 shrink-0 text-primary" aria-hidden="true" /><span className="flex-1">{zh ? `来源和时间统计 · ${total} 条` : `Source and publication statistics · ${total} items`}</span><ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" /></summary>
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
