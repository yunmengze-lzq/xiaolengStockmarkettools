import { useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import apiClient from '../../api';
import { PriceWorkspace } from '../../pages/StockPricePage';
import type {StockBar} from '../../api/stocks';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

const instruments = {
  sse: ['上证综指', 'Shanghai Composite', '#d06b53', '点', 'A 股大盘方向'],
  hsi: ['恒生指数', 'Hang Seng', '#9174cb', '点', '港股风险偏好'],
  nasdaq: ['纳斯达克综合指数', 'Nasdaq Composite', '#398cbc', '点', '美国成长股风险偏好'],
  sp500: ['标普 500', 'S&P 500', '#31978b', '点', '美国大盘股表现'],
  gold: ['COMEX 黄金期货', 'COMEX gold futures', '#be8f2d', 'USD/oz', '美元计价黄金期货，换月可能影响区间变化'],
  us10y: ['美国十年期国债收益率', 'US 10-year Treasury yield', '#9474b8', '%', '美元长期利率；收益率上行对应存量债券价格承压'],
} as const;
type Id = keyof typeof instruments;
type Point = StockBar;
type Asset = {id: Id; symbol: string; source: string | null; status: string; points: Point[]};
function movement(asset: Asset, sessions: number) {
  const last = asset.points.at(-1)?.close, start = asset.points.at(-1-sessions)?.close;
  if (last == null || start == null || start === 0) return null;
  return asset.id === 'us10y' ? (last - start) * 100 : (last / start - 1) * 100;
}
function signed(value: number | null, unit: string) {
  return value == null ? '—' : (value > 0 ? '+' : '') + value.toFixed(2) + unit;
}
export function MacroWorkspace() {
  const zh = useUiLanguage().language === 'zh';
  const [assets,setAssets] = useState<Asset[]>([]);
  const [failed,setFailed] = useState(false);
  const [loading,setLoading] = useState(true);
  const [revision,setRevision] = useState(0);
  const [id,setId] = useState<Id>(() => {
    const saved = sessionStorage.getItem('dsa.macro-asset');
    return saved && Object.hasOwn(instruments, saved) ? saved as Id : 'nasdaq';
  });
  const [range,setRange] = useState(60);
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get<{assets:Asset[]}>('/api/v1/stocks/macro-overview',{signal:controller.signal}).then(({data}) => {
      if (!controller.signal.aborted) {setAssets(data.assets);setFailed(false);}
    }).catch(() => {if (!controller.signal.aborted) setFailed(true);}).finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  },[revision]);
  const priceAssets = assets.filter(a => a.id !== 'us10y' && a.points.length);
  const days = [...new Set(priceAssets.flatMap(a => a.points.map(p => p.date)))].sort().slice(-range);
  const prices = priceAssets.map(a => new Map(a.points.map(p => [p.date,p.close])));
  const start = days.find(day => prices.every(series => series.has(day)));
  const comparison = days.filter(day => start && day >= start).map(day => Object.fromEntries([
    ['date',day],...priceAssets.map((asset,i) => [asset.id,prices[i].has(day) ? (prices[i].get(day)! / prices[i].get(start!)! - 1) * 100 : null]),
  ]));
  const selected = assets.find(a => a.id === id);
  const equity = assets.filter(a => ['nasdaq','sp500','sse','hsi'].includes(a.id) && movement(a,5) != null);
  const gold = assets.find(a => a.id === 'gold'), rate = assets.find(a => a.id === 'us10y');
  return <section className="mb-6 min-w-0 space-y-4" aria-label={zh ? '跨资产宏观观察' : 'Cross-asset dashboard'}>
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">{zh ? '跨资产宏观观察' : 'Cross-asset overview'}</h2><p className="mt-1 text-xs text-secondary-text">{zh ? '按市场当地交易日展示，最新一期盘中可能变化 · 指数、期货与利率' : 'Exchange-local daily observations · equity, futures and rates'}</p></div>
      <button disabled={loading} className="btn-secondary" onClick={() => {setLoading(true);setRevision(n=>n+1);}}>{zh ? '刷新行情' : 'Refresh data'}</button></header>
    {loading && <p role="status">{zh ? '正在读取日线…' : 'Loading daily observations…'}</p>}
    {failed && <p role="alert">{zh ? '本轮行情读取失败，可以重试。' : 'Market data request failed. Retry above.'}</p>}
    {assets.length > 0 && <>
      <div className="rounded-xl border border-border bg-card p-4 text-sm"><h3 className="font-semibold">{zh?'宏观方向 · 近五个交易期':'Macro readings · five sessions'}</h3><p className="mt-2 leading-6 text-secondary-text">{zh ? `有数据的 ${equity.length} 个股指中，${equity.filter(a=>movement(a,5)!>0).length} 个上涨。黄金期货变化 ${signed(gold?movement(gold,5):null,'%')}，十年美债收益率变化 ${signed(rate?movement(rate,5):null,' bp')}。${equity.length < 2 ? '权益样本不足，方向待确认。' : equity.every(a=>movement(a,5)!>0) ? '跟踪股指同步走强，下一步核对上涨家数与成交量是否同步扩张。' : equity.every(a=>movement(a,5)!<0) ? '跟踪股指同步回落，优先复核权益敞口和组合回撤。' : '股指走势分化，宜分市场核对强弱，单一指数难以代表全球权益。'}` : `${equity.filter(a=>movement(a,5)!>0).length} of ${equity.length} equity indices rose. Gold ${signed(gold?movement(gold,5):null,'%')}, Treasury yield ${signed(rate?movement(rate,5):null,' bp')}. Compare participation with the rate backdrop.`}</p></div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full whitespace-nowrap text-right text-sm tabular-nums"><caption className="p-3 text-left font-medium">{zh ? '市场一览 · 选择资产查看走势图' : 'Market overview · select an asset to chart'}</caption><thead><tr>{(zh?['资产','最近观测','数值','1 期','5 期','20 期','来源']:['Asset','As of','Level','1 bar','5 bars','20 bars','Provider']).map(c=><th key={c} className="px-3 py-3">{c}</th>)}</tr></thead><tbody>{assets.map(a=>{
        const instrument=instruments[a.id],last=a.points.at(-1);
        return <tr key={a.id} className="border-t border-border"><td className="sticky left-0 bg-card px-3 text-left"><button type="button" aria-pressed={id===a.id} className={`min-h-11 text-left ${id===a.id ? "font-bold text-[hsl(var(--primary))]" : "underline underline-offset-4"}`} onClick={()=>{setId(a.id);sessionStorage.setItem('dsa.macro-asset',a.id);}}>{instrument[zh?0:1]}</button></td><td className="px-3">{last?.date ?? '—'}</td><td className="px-3">{last?.close.toLocaleString(undefined,{maximumFractionDigits:2}) ?? '—'} {instrument[3]}</td>{[1,5,20].map(n=><td key={n} className="px-3">{signed(movement(a,n),a.id==='us10y'?' bp':'%')}</td>)}<td className="px-3">{a.source ?? '—'} {a.status==='cached'?' · 缓存':a.status==='unavailable'?' · 暂缺':''}</td></tr>;
      })}</tbody></table></div>

      {selected && <PriceWorkspace key={id} stockCode={selected.symbol} embedded supplied={{bars:selected.points,name:instruments[id][zh?0:1],unit:instruments[id][3],source:selected.source || '—'}} />}
      <details className="rounded-xl border border-border"><summary className="cursor-pointer p-4 text-sm font-semibold">{zh?'比较跨资产相对表现':'Compare relative performance'}</summary>
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{zh ? '相对表现' : 'Relative performance'} (%)</h3><select className="rounded border border-border bg-card p-1 text-sm" aria-label={zh ? '图表范围' : 'Chart range'} value={range} onChange={e=>setRange(Number(e.target.value))}>{[20,60,120].map(n=><option key={n} value={n}>{n} {zh ? '个交易日期' : 'trading dates'}</option>)}</select></div>
        <p className="my-2 text-xs text-secondary-text">{zh ? '从首个共同交易日收盘归零，以各自报价币种比较价格变化。休市或缺测由相邻观测连线，美债收益率单独以基点比较。' : 'Price changes in local currencies from the first common close. Lines connect observed sessions. Yield changes are in basis points.'}</p>
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">{priceAssets.map(a=><span key={a.id}><b style={{color:instruments[a.id][2]}}>━ </b>{instruments[a.id][zh?0:1]}</span>)}</div>
        {comparison.length > 1 ? <div className="h-60"><ResponsiveContainer width="100%" height="100%"><LineChart data={comparison} margin={{right:12}}><CartesianGrid vertical={false} stroke="currentColor" opacity={0.12}/><XAxis dataKey="date" tickFormatter={d=>d.slice(5)} minTickGap={30} tick={{fontSize:11}}/><YAxis width={48} tickFormatter={v=>v.toFixed(1)+'%'} tick={{fontSize:11}}/><Tooltip contentStyle={{background:'hsl(var(--card))'}} formatter={v=>signed(Number(v),'%')}/>{priceAssets.map(a=><Line key={a.id} name={instruments[a.id][zh?0:1]} dataKey={a.id} stroke={instruments[a.id][2]} strokeWidth={2} dot={false} connectNulls isAnimationActive={false}/>)}</LineChart></ResponsiveContainer></div> : <p>{zh ? '共同交易日不足。可逐项查看下方数据。' : 'Insufficient common dates.'}</p>}
      </div>
      </details>
    </>}
  </section>;
}
