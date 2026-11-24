import { Link, useLocation } from 'react-router-dom';
import { resolveQuoteSymbol } from '../../utils/quoteSymbol';
import { ruleDays, rulePeriods, ruleShortPeriods, strategyDiscussionPrompt, validateStrategyDraft, type StrategyDraft } from '../../utils/strategyDraft';
import { useEffect, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { stocksApi, type StockBar } from '../../api/stocks';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

type Settings = Omit<StrategyDraft, 'rule'> & { rule: StrategyDraft['rule'] | '' };
const defaults: Settings = { symbol: '', rule: '', days: 365, period: 20, short: 5, fee: 0.1 };
const strategyNames = {
  'price-ma': ['价格突破均线', 'Price vs. moving average'],
  'ma-cross': ['双均线交叉', 'Dual moving-average cross'],
  breakout: ['区间突破', 'Channel breakout'],
} as const;

function mean(bars: StockBar[]) {
  return bars.reduce((sum, bar) => sum + bar.close, 0) / bars.length;
}

function simulate(raw: StockBar[], settings: Settings) {
  const bars = [...new Map(raw.filter(bar =>
    Number.isFinite(Date.parse(bar.date)) && [bar.open, bar.high, bar.low, bar.close].every(value => Number.isFinite(value) && value > 0),
  ).map(bar => [bar.date, bar])).values()].sort((a, b) => a.date.localeCompare(b.date));
  const warmup = settings.period + (settings.rule === 'breakout' ? 1 : 0);
  if (bars.length <= warmup) return { available: bars.length, minimum: warmup + 1, curve: [] };

  const cutoff = Date.parse(bars[bars.length - 1].date) - (settings.days - 1) * 86400000;
  const start = Math.max(warmup, bars.findIndex(bar => Date.parse(bar.date) >= cutoff));
  const fee = settings.fee / 100;
  let cash = 100, units = 0, peak = 100, drawdown = 0, trades = 0;
  const curve = bars.slice(start).map((bar, offset) => {
    const i = start + offset;
    const close = bars[i - 1].close;
    const average = mean(bars.slice(i - settings.period, i));
    let hold = close > average;
    if (settings.rule === 'ma-cross') hold = mean(bars.slice(i - settings.short, i)) > average;
    if (settings.rule === 'breakout') {
      const prior = bars.slice(i - 1 - settings.period, i - 1);
      hold = units > 0 ? close >= Math.min(...prior.map(row => row.low)) : close > Math.max(...prior.map(row => row.high));
    }
    if (hold && units === 0) {
      units = cash / (bar.open * (1 + fee));
      cash = 0;
      trades++;
    } else if (!hold && units > 0) {
      cash = units * bar.open * (1 - fee);
      units = 0;
      trades++;
    }
    const nav = cash + units * bar.close;
    peak = Math.max(peak, nav);
    drawdown = Math.min(drawdown, nav / peak - 1);
    return { date: bar.date, nav, benchmark: 100 * bar.close / (bars[start].open * (1 + fee)) };
  });
  return { curve, available: bars.length, minimum: warmup + 1, drawdown, trades };
}

type Run = { settings: Settings; output: ReturnType<typeof simulate> };
const storageKey = 'dsa.rule-backtest';
function readSaved() {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) || 'null') as { settings: Settings; result: Run | null } | null;
  } catch { return null; }
}

export function RuleBacktest() {
  const zh = useUiLanguage().language === 'zh';
  const { state } = useLocation();
  const draft = validateStrategyDraft(state?.strategyDraft);
  const [settings, setSettings] = useState(() => draft ?? readSaved()?.settings ?? defaults);
  const [result, setResult] = useState(() => readSaved()?.result ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const index = zh ? 0 : 1;
  const { rule, period, short, fee } = settings;
  const valid = validateStrategyDraft(settings);
  const descriptions = {
    'price-ma': zh ? '收盘高于指定均线时持仓，跌回均线时退出。' : 'Hold above the average and exit at or below it.',
    'ma-cross': zh ? '短均线高于长均线时持仓，反向时退出。' : 'Hold while the short average exceeds the long average.',
    breakout: zh ? '收盘突破前 N 期最高价买入，跌破前 N 期最低价退出。' : 'Enter above the prior high, exit below the prior low.',
  };
  useEffect(() => { sessionStorage.setItem(storageKey, JSON.stringify({ settings, result })); }, [settings, result]);

  async function run(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !valid) return;
    const parameters = valid;
    setBusy(true);
    setError('');
    try {
      const history = await stocksApi.getHistory(parameters.symbol, 'daily', parameters.days + Math.ceil((parameters.period + 2) * 7 / 5) + 14);
      const output = simulate(history.data, parameters);
      if (!output.curve.length) {
        setError(zh ? `收到 ${output.available} 根有效日线，当前策略至少需要 ${output.minimum} 根。` : `Received ${output.available} valid bars. This strategy needs ${output.minimum}.`);
      } else {
        setResult({ settings: parameters, output });
      }
    } catch {
      setError(zh ? '行情请求失败，请检查代码或数据源后重试。' : 'Price request failed. Check the symbol or provider and retry.');
    } finally {
      setBusy(false);
    }
  }

  const field = 'mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-foreground';
  const final = result?.output.curve.at(-1);
  const metrics = final && result ? [
    [zh ? '策略收益' : 'Strategy return', `${(final.nav - 100).toFixed(2)}%`],
    [zh ? '买入持有' : 'Buy and hold', `${(final.benchmark - 100).toFixed(2)}%`],
    [zh ? '最大回撤' : 'Max drawdown', `${(100 * (result.output.drawdown ?? 0)).toFixed(2)}%`],
    [zh ? '成交次数' : 'Executions', result.output.trades ?? 0],
  ] : [];
  return <section className="my-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{zh ? '配置策略' : 'Configure strategy'}</h2>
      <Link to="/chat?workflow=backtest" state={{ skillDraft: strategyDiscussionPrompt(resolveQuoteSymbol(settings.symbol) ?? '', zh) }} className="btn-secondary min-h-11">{zh ? '与 AI 讨论策略' : 'Discuss with AI'}</Link>
    </div>
    {draft && <p role="status" className="mt-2 text-sm text-secondary-text">{zh ? '已导入策略草稿。请核对参数，再手动运行。' : 'Draft imported. Review the inputs, then run it manually.'}</p>}
    <form className="mt-4 space-y-4" onSubmit={run}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">{zh ? '回测标的' : 'Symbol'}<input required placeholder="SPY / AAPL / 600519" className={field} value={settings.symbol} onChange={e => setSettings({ ...settings, symbol: e.target.value })} /></label>
        <label className="text-sm">{zh ? '策略' : 'Strategy'}<select aria-label={zh ? '策略' : 'Strategy'} required className={field} value={rule} onChange={e => setSettings({ ...settings, rule: e.target.value as Settings['rule'] })}>
          <option value="">{zh ? '选择策略' : 'Choose a strategy'}</option>{Object.entries(strategyNames).map(([id, name]) => <option key={id} value={id}>{name[index]}</option>)}
        </select></label>
        <label className="text-sm">{zh ? '回测区间' : 'Test window'}<select className={field} value={settings.days} onChange={e => setSettings({ ...settings, days: Number(e.target.value) })}>{ruleDays.map(value => <option key={value} value={value}>{value} {zh ? '日' : 'days'}</option>)}</select></label>
        <label className="text-sm">{zh ? '单边成本 (%)' : 'Cost per side (%)'}<input className={field} type="number" required min={0} max={5} step={0.01} value={Number.isFinite(fee) ? fee : ''} onChange={e => setSettings({ ...settings, fee: e.target.valueAsNumber })} /></label>
        {rule && <label className="text-sm">{rule === 'breakout' ? (zh ? '区间长度' : 'Channel length') : (zh ? '均线周期' : 'MA length')}<select className={field} value={period} onChange={e => setSettings({ ...settings, period: Number(e.target.value) })}>{rulePeriods.map(value => <option key={value}>{value}</option>)}</select></label>}
        {rule === 'ma-cross' && <label className="text-sm">{zh ? '短均线周期' : 'Short MA'}<select className={field} value={short} onChange={e => setSettings({ ...settings, short: Number(e.target.value) })}>{ruleShortPeriods.map(value => <option key={value}>{value}</option>)}</select></label>}
      </div>
      {rule && <p className="text-sm leading-6 text-secondary-text">{descriptions[rule]} {zh ? '收盘确认信号，下一交易日开盘成交。' : 'Signals use the close and execute at the next open.'}</p>}
      {rule === 'ma-cross' && short >= period && <p className="text-sm text-danger">{zh ? '短均线周期必须小于长均线。' : 'The short MA must be smaller.'}</p>}
      <button className="btn-primary min-h-11 w-full sm:w-auto" disabled={!valid || busy}>{busy ? (zh ? '读取行情并计算…' : 'Loading and simulating…') : (zh ? '运行策略回测' : 'Run strategy backtest')}</button>
    </form>
    {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    {result?.settings.rule && final && <div className="mt-5 border-t border-border pt-4">
      <h3 className="font-semibold">{result.settings.symbol} · {strategyNames[result.settings.rule][index]}</h3>
      <p className="mt-1 text-xs text-secondary-text">{result.output.curve[0].date} → {final.date} · {result.output.curve.length} {zh ? '个交易日' : 'sessions'} · {result.settings.fee}% {zh ? '单边成本' : 'per side'} · {result.settings.rule === 'ma-cross' ? `${result.settings.short}/` : ''}{result.settings.period} {zh ? '期' : 'bars'}</p>
      <dl className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{metrics.map(([label, value]) => <div key={label}><dt className="text-xs text-secondary-text">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}</dl>
      <figure className="h-56 min-w-0" aria-label={zh ? '净值曲线，初始净值 100' : 'NAV chart, base 100'}>
        <ResponsiveContainer width="100%" height="100%"><LineChart data={result.output.curve}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="date" minTickGap={28} tick={{fontSize:10}} tickFormatter={date => date.slice(5)} />
          <YAxis width={38} domain={['auto','auto']} tick={{fontSize:10}} />
          <Tooltip formatter={value => Number(value).toFixed(2)} contentStyle={{ background: 'var(--color-card)' }} />
          <Legend /><Line name={zh ? '策略净值' : 'Strategy NAV'} dataKey="nav" stroke="hsl(var(--primary))" dot={false} isAnimationActive={false} />
          <Line name={zh ? '买入持有' : 'Buy and hold'} dataKey="benchmark" stroke="#6598bf" dot={false} isAnimationActive={false} />
        </LineChart></ResponsiveContainer>
      </figure>
    </div>}
  </section>;
}
