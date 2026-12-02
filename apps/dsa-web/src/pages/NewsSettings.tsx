import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Eye, Languages, Radio, Rss, Save } from 'lucide-react';
import { intelligenceApi, type IntelligenceSource } from '../api/intelligence';
import { systemConfigApi } from '../api/systemConfig';
import { getParsedApiError } from '../api/error';
import { useUiLanguage } from '../contexts/UiLanguageContext';
import { resolveQuoteSymbol } from '../utils/quoteSymbol';

const publishers = [
  { name: 'Bloomberg Markets', topic: '美股与全球市场', en: 'Markets', market: 'us', url: 'https://feeds.bloomberg.com/markets/news.rss' },
  { name: 'Reuters · Google News 索引', topic: 'Reuters 标题索引', en: 'Reuters headline index', market: 'us', url: 'https://news.google.com/rss/search?q=site%3Areuters.com%20markets%20when%3A1d&hl=en-US&gl=US&ceid=US%3Aen' },
  { name: '财联社电报 · NewsNow', topic: '电报快讯', en: 'China market wires', market: 'cn', url: 'https://newsnow.busiyi.world/api/s?id=cls-telegraph', type:'newsnow' },
  { name: '金十数据 · NewsNow', topic: '宏观快讯', en: 'Macro news', market: 'cn', url: 'https://newsnow.busiyi.world/api/s?id=jin10', type:'newsnow' },
  { name: '中国新闻网 · 财经', topic: '中国财经', en: 'China finance', market: 'cn', url: 'https://www.chinanews.com.cn/rss/finance.xml' },
  { name: '中国新闻网 · 时政', topic: '中国政策', en: 'China policy', market: 'cn', url: 'https://www.chinanews.com.cn/rss/china.xml' },
  { name: 'Federal Reserve', topic: '货币政策', en: 'Monetary policy', market: 'us', url: 'https://www.federalreserve.gov/feeds/press_all.xml' },
  { name: 'SEC Press Releases', topic: '证券监管', en: 'Regulation', market: 'us', url: 'https://www.sec.gov/news/pressreleases.rss' },
  { name: 'NVIDIA Newsroom', topic: '公司新闻稿 · NVDA', en: 'Company releases · NVDA', market: 'us', url: 'https://nvidianews.nvidia.com/cats/press_release.xml', symbol: 'NVDA' },
  { name: 'MarketWatch', topic: '市场快讯', en: 'Market news', market: 'global', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
];
const empty = { name: '', market: 'global', url: '', source_type: 'rss', symbol: '' };
const input = 'mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-foreground';

const translationKey = 'NEWS_TRANSLATOR_AZURE_KEY';
const translationRegion = 'NEWS_TRANSLATOR_AZURE_REGION';

function NewsTranslationSettings({ zh }: { zh: boolean }) {
  const [key, setKey] = useState('');
  const [region, setRegion] = useState('');
  const [configured, setConfigured] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  async function load() {
    try {
      const config = await systemConfigApi.getConfig(false);
      setConfigured(config.items.some(item => item.key === translationKey && item.isMasked));
      setRegion(config.items.find(item => item.key === translationRegion)?.value ?? '');
      setLoaded(true);
      setStatus('');
    } catch {
      setStatus(zh ? '读取失败，请重试。' : 'Could not load. Try again.');
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>, clear: boolean) {
    event.preventDefault();
    setSaving(true);
    try {
      const config = await systemConfigApi.getConfig(false);
      const items = [{ key: translationRegion, value: clear ? '' : region.trim() }];
      if (clear || key.trim()) items.push({ key: translationKey, value: clear ? '' : key.trim() });
      const result = await systemConfigApi.update({ configVersion: config.configVersion, maskToken: config.maskToken, items });
      if (!result.reloadTriggered) {
        setStatus(zh ? '已保存，需重启服务后生效。' : 'Saved. Restart the service to apply.');
        return;
      }
      setKey('');
      await load();
      setStatus(zh ? '翻译设置已保存。' : 'Translation settings saved.');
    } catch {
      setStatus(zh ? '保存失败，密钥设置未确认。' : 'Could not confirm the settings were saved.');
    } finally {
      setSaving(false);
    }
  }

  return <details className="group rounded-xl border border-border bg-card px-3" onToggle={event => {
    if (event.currentTarget.open && !loaded) void load();
  }}>
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold">
      <Languages className="size-4 text-primary" aria-hidden="true" /><span className="flex-1">{zh ? '新闻翻译' : 'News translation'}</span><ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <form className="space-y-3 pb-3" onSubmit={event => void save(event, (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'clear')}>
      <p className="text-sm text-secondary-text">{zh ? '默认用 MyMemory 翻译公开标题。用 Azure Translator 可同时翻译标题和摘要，无需分析模型。' : 'MyMemory translates public headlines by default. Azure Translator can also translate summaries without an analysis model.'}</p>
      {loaded ? <fieldset disabled={saving} className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">{zh ? 'Azure 翻译密钥' : 'Azure Translator key'}<input type="password" className={input} autoComplete="new-password" value={key} onChange={event => setKey(event.target.value)} placeholder={configured ? (zh ? '已配置，留空保留' : 'Configured. Leave blank to keep it.') : undefined} /></label>
        <label className="text-sm">{zh ? '资源区域（全局资源可留空）' : 'Resource region (optional for global resources)'}<input className={input} autoComplete="off" value={region} onChange={event => setRegion(event.target.value)} /></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" className="btn-primary text-sm" disabled={!configured && !key.trim()}><Save className="size-4" aria-hidden="true" />{zh ? '保存翻译设置' : 'Save translation settings'}</button>
          {configured && <button type="submit" value="clear" className="min-h-11 px-2 text-sm text-secondary-text">{zh ? '改用公共翻译' : 'Use public translation'}</button>}
        </div>
      </fieldset> : <button type="button" className="text-sm text-primary" onClick={() => void load()}>{zh ? '读取翻译设置' : 'Load translation settings'}</button>}
      {status && <p role="status" className="text-xs text-secondary-text">{status}</p>}
    </form>
  </details>;
}

export default function NewsSettings() {
  const zh = useUiLanguage().language === 'zh';
  const [draft, setDraft] = useState(empty);
  const [sources, setSources] = useState<IntelligenceSource[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [titles, setTitles] = useState<string[]>([]);
  const [loadError, setLoadError] = useState(false);
  async function load() {
    try { setSources((await intelligenceApi.listSources()).items); setLoadError(false); }
    catch { setLoadError(true); }
  }
  useEffect(() => { void load(); }, []);
  function edit(next: typeof empty) { setDraft(next); setTitles([]); setMessage(''); }
  async function submit(preview: boolean) {
    setBusy(true); setTitles([]); setMessage('');
    try {
      const { symbol: raw, ...feed } = draft;
      const symbol = raw.trim() ? resolveQuoteSymbol(raw) : null;
      if (raw.trim() && (!symbol || feed.market === 'global')) {
        setMessage(zh ? '绑定股票时，请填写有效代码并选择对应市场。' : 'Enter a valid symbol and select its listing market.');
        return;
      }
      const result = await intelligenceApi.configureSource({
        ...feed, scope_type: symbol ? 'symbol' : 'market', scope_value: symbol ?? undefined,
      }, preview);
      if (preview) {
        setMessage(zh ? `试读返回 ${result.count} 条样本` : `${result.count} preview items`);
        setTitles(result.samples.map(item => item.title));
      } else {
        setDraft(empty);
        try { await intelligenceApi.fetchSource(result.id); setMessage(zh ? '已保存并完成首次抓取。' : 'Saved and fetched.'); }
        catch { setMessage(zh ? '已保存，首次抓取失败。请检查来源状态。' : 'Saved. Initial fetch failed.'); }
        await load();
      }
    } catch (error) {
      const reason = getParsedApiError(error).rawMessage;
      setMessage(/private or local|not allowed/.test(reason)
        ? (zh ? '连接被阻止。服务器要求订阅地址解析到公网，请检查 DNS 或代理。此次操作未写入来源。' : 'Blocked. Check the server DNS or proxy for a public feed address.')
        : reason);
    } finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-5xl space-y-5 pb-12">
    <Link className="inline-flex min-h-11 items-center text-sm text-secondary-text" to="/settings">← {zh ? '接入与配置' : 'Connections'}</Link>
    <header className="border-b border-border pb-5"><h1 className="text-2xl font-semibold">{zh ? '新闻订阅' : 'News subscriptions'}</h1>
      <p className="mt-2 text-sm text-secondary-text">{zh ? '选择出版机构试读，也可以输入自己的订阅地址。保存后会抓取第一批消息。' : 'Choose a publisher or enter a feed URL. Saving starts the first fetch.'}</p></header>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <form className="rounded-2xl border border-border bg-card p-5 sm:p-6" onSubmit={e => { e.preventDefault(); void submit(((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value !== 'save'); }}>
        <fieldset disabled={busy} className="space-y-4">
          <legend className="mb-3 font-semibold">{zh ? '添加来源' : 'Add a feed'}</legend>
          <div className="flex flex-wrap gap-2">{publishers.map(p => <button type="button" key={p.name} onClick={() => edit({ name:p.name,url:p.url,market:p.market,source_type:p.type || 'rss',symbol:p.symbol || '' })} aria-pressed={draft.url === p.url} className="rounded-xl border border-border px-3 py-2 text-left hover:bg-hover aria-pressed:border-[hsl(var(--primary))]"><span className="block text-sm font-medium">{p.name}</span><small className="text-muted-text">{zh ? p.topic : p.en}</small></button>)}</div>
          <label className="block text-sm">{zh ? '订阅地址' : 'Feed URL'}<input className={input} type="url" required maxLength={1000} value={draft.url} onChange={e => edit({...draft,url:e.target.value})} placeholder="https://…/feed.xml" /></label>
          <label className="block text-sm">{zh ? '来源名称' : 'Source name'}<input className={input} required maxLength={100} value={draft.name} onChange={e => edit({...draft,name:e.target.value})} /></label>
          <div className="grid grid-cols-2 gap-3"><label>{zh ? '市场' : 'Market'}<select className={input} value={draft.market} onChange={e => edit({...draft,market:e.target.value})}>{['global','cn','hk','us','jp','kr','tw'].map((m,i) => <option key={m} value={m}>{zh ? ['全球','A 股','港股','美股','日本','韩国','台湾'][i] : m.toUpperCase()}</option>)}</select></label>
          <label>{zh ? '格式' : 'Format'}<select className={input} value={draft.source_type} onChange={e => edit({...draft,source_type:e.target.value})}>{['rss','atom','newsnow'].map(t => <option value={t} key={t}>{t.toUpperCase()}</option>)}</select></label></div>
          <label className="block text-sm">{zh ? '关联股票（可选）' : 'Link to a stock (optional)'}
            <input className={input} maxLength={32} value={draft.symbol} onChange={e => edit({...draft,symbol:e.target.value})} placeholder="NVDA / 00700.HK / 600519" />
            <span className="mt-1 block text-xs leading-5 text-secondary-text">
              {zh ? '公司专用订阅填股票代码；市场快讯留空。' : 'Enter a code for company-specific feeds. Leave blank for market news.'}
            </span>
          </label>
          <div className="flex flex-wrap gap-3"><button className="btn-secondary" value="preview"><Eye className="size-4 text-primary" aria-hidden="true" />{zh ? '试读标题' : 'Preview headlines'}</button><button className="btn-primary" value="save"><Save className="size-4" aria-hidden="true" />{zh ? '保存并抓取' : 'Save and fetch'}</button></div>
        </fieldset>
        <p className="mt-3 text-sm" role="status">{busy ? (zh ? '连接中…' : 'Connecting…') : message}</p>
        {titles.length > 0 && <ul className="list-disc space-y-2 pl-5 text-sm">{titles.map((title,i) => <li key={i}>{title}</li>)}</ul>}
      </form>
      <aside className="rounded-2xl border border-border bg-card p-5"><h2 className="flex items-center gap-2 font-semibold"><Radio size={18}/>{zh ? '已登记来源' : 'Registered feeds'}</h2>
        {loadError ? <button onClick={() => void load()}>{zh ? '读取失败，重试' : 'Retry loading feeds'}</button> : sources.length ? sources.map(s => <p key={s.id} className="mt-3 border-t border-border pt-3 text-sm">{s.name}{s.scopeValue ? ` · ${s.scopeValue}` : ''}</p>) : <p className="mt-4 flex gap-2 text-sm text-muted-text"><Rss size={16}/>{zh ? '尚无订阅，保存后在这里查看。' : 'Saved feeds appear here.'}</p>}</aside>
    </div>
    <NewsTranslationSettings zh={zh} />
  </main>;
}
