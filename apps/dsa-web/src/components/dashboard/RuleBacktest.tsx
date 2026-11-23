import { useState } from 'react';
import { stocksApi, type StockBar } from '../../api/stocks';
import AnalyticFigure from '../common/AnalyticFigure';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

function simulate(bars: StockBar[], window: number, days: number) {
  const data = bars.filter(b=>b.open>0 && b.close>0 && Number.isFinite(Date.parse(b.date))).sort((a,b)=>a.date.localeCompare(b.date));
  if (data.length <= window) return null;
  let cash=1, units=0, trades=0, peak=1, drawdown=0;
  const curve = [];
  const cutoff = Date.parse(data[data.length-1].date) - (days-1)*86400000;
  const start = Math.max(window, data.findIndex(bar => Date.parse(bar.date) >= cutoff));
  for(let i=start;i<data.length;i++) {
    const bar=data[i], mean=data.slice(i-window,i).reduce((sum,b)=>sum+b.close,0)/window;
    const long=data[i-1].close>mean;
    if(long && !units){ units=cash/(bar.open*1.001);cash=0;trades++; }
    else if(!long && units){cash=units*bar.open*0.999;units=0;trades++;}
    const equity=cash+units*bar.close;
    peak=Math.max(peak,equity);drawdown=Math.min(drawdown,equity/peak-1);
    curve.push({label:bar.date,time:Date.parse(bar.date),value:equity*100});
  }
  return {curve,trades,drawdown,benchmark:data.at(-1)!.close/data[start].open-1};
}

export function RuleBacktest() {
  const zh=useUiLanguage().language==='zh';
  const [lookback,setLookback]=useState(365);
  const [symbol,setSymbol]=useState('SPY'), [period,setPeriod]=useState(20),[busy,setBusy]=useState(false);
  const [result,setResult]=useState<ReturnType<typeof simulate>>(null),[error,setError]=useState(''),[label,setLabel]=useState('');
  return <section className="my-3 rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">{zh?'行情策略回测':'Price strategy backtest'}</h2>
    <p className="my-2 text-sm text-secondary-text">{zh?'前一周期收盘高于均线则持有，其他时间持现金，下一交易日开盘执行。每次买卖按成交额计 0.1% 成本，期末按收盘估值。':'Hold above the prior closing average, otherwise hold cash. Execute at next open, with 0.1% per trade. Mark to final close.'}</p>
    <form className="flex flex-wrap items-end gap-3" onSubmit={async e=>{e.preventDefault();if(busy||!symbol.trim())return;setBusy(true);setError('');setResult(null);try{
      const code=symbol.trim().toUpperCase();const data=await stocksApi.getHistory(code,'daily',lookback+period);
      const output=simulate(data.data,period,lookback);if(!output){setError(zh ? `返回 ${data.data.length} 根日线，MA${period} 至少需要 ${period+1} 根有效日线。请切换标的或缩短均线。` : `Received ${data.data.length} bars. MA${period} requires ${period+1} valid bars.`);return;}setResult(output);setLabel(code+' · MA'+period+' · '+output.curve[0].label+' — '+output.curve.at(-1)!.label);
    }catch{setError(zh?'行情请求未完成，请重试并检查数据源状态。':'Insufficient price history. Check symbol, data source or window.');}finally{setBusy(false);}}}>
      <label className="text-sm">{zh?'回测标的':'Symbol'} <input className="w-28 rounded border border-border bg-background p-2" required value={symbol} onChange={e=>setSymbol(e.target.value)}/></label>
      <label className="text-sm">{zh?'回测区间':'History request'} <select className="rounded border border-border bg-card p-2" value={lookback} onChange={e=>setLookback(Number(e.target.value))}>{[90,180,365].map(n=><option key={n} value={n}>{n} {zh?'日':'days'}</option>)}</select></label>
      <label className="text-sm">MA <select className="rounded border border-border bg-card p-2" value={period} onChange={e=>setPeriod(Number(e.target.value))}>{[5,10,20,60].map(n=><option key={n}>{n}</option>)}</select></label>
      <button className="btn-primary" disabled={busy}>{busy?(zh?'计算中…':'Computing…'):(zh?'运行均线回测':'Run MA backtest')}</button>
    </form>{error && <p role="alert" className="mt-2 text-sm">{error}</p>}
    {result && <AnalyticFigure timeline title={label} unit={zh?'净值（初始 100）':'NAV (base 100)'} scope={zh?`策略收益 ${(result.curve.at(-1)!.value-100).toFixed(2)}% · 同期标的价格变化 ${(100*result.benchmark).toFixed(2)}% · 最大回撤 ${(100*result.drawdown).toFixed(2)}% · 成交 ${result.trades} 次`:`Return ${(result.curve.at(-1)!.value-100).toFixed(2)}% · Benchmark ${(100*result.benchmark).toFixed(2)}% · Drawdown ${(100*result.drawdown).toFixed(2)}% · Trades ${result.trades}`} rows={result.curve}/>}
  </section>;
}
