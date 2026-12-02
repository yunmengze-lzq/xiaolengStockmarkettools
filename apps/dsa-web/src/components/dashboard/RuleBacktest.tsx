import { ChevronDown, FlaskConical, MessageSquareText, SlidersHorizontal } from 'lucide-react';
import { Button } from '../common';
import { Link, useLocation } from 'react-router-dom';
import { resolveQuoteSymbol } from '../../utils/quoteSymbol';
import { ruleDays, rulePeriods, ruleShortPeriods, strategyDiscussionPrompt, validateStrategyDraft, type StrategyDraft } from '../../utils/strategyDraft';
import { useEffect, useState } from 'react';
import { stocksApi } from '../../api/stocks';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import { runRuleBacktest } from '../../utils/ruleBacktest';
import { RuleBacktestReport, type RuleBacktestRun } from './RuleBacktestReport';

type Settings = Omit<StrategyDraft, 'rule'> & { rule: StrategyDraft['rule'] | '' };
const defaults: Settings = { symbol: '', rule: '', days: 365, period: 20, short: 5, fee: 0.1 };
const strategyNames = {
  'price-ma': ['价格突破均线', 'Price vs. moving average'],
  'ma-cross': ['双均线交叉', 'Dual moving-average cross'],
  breakout: ['区间突破', 'Channel breakout'],
  bollinger: ['布林带回归', 'Bollinger mean reversion'],
} as const;

const storageKey = 'dsa.rule-backtest';
function readSaved() {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) || 'null') as { settings: Settings; result: RuleBacktestRun | null } | null;
  } catch { return null; }
}

export function RuleBacktest() {
  const zh = useUiLanguage().language === 'zh';
  const { state } = useLocation();
  const draft = validateStrategyDraft(state?.strategyDraft);
  const [settings, setSettings] = useState(() => draft ?? readSaved()?.settings ?? defaults);
  const [result, setResult] = useState(() => {
    const saved = readSaved()?.result;
    return !draft && saved?.report?.curve.length ? saved : null;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const index = zh ? 0 : 1;
  const { rule, period, short, fee } = settings;
  const valid = validateStrategyDraft(settings);
  const isIndex = resolveQuoteSymbol(settings.symbol)?.startsWith('^');
  const descriptions = {
    'price-ma': zh ? '用一条均线判断趋势。收盘在均线上方就持有，跌回均线时退出。震荡时容易反复成交。' : 'Follow one moving average. Hold above it and exit at or below it. Sideways markets can cause frequent trades.',
    'ma-cross': zh ? '用短均线和长均线确认趋势。短线上穿长线后持有，反向时退出。信号通常更慢。' : 'Hold when the short average exceeds the long one. Exit on reversal. Signals tend to arrive later.',
    breakout: zh ? '收盘突破前 N 日最高价后入场，跌破前 N 日最低价时退出。适合检验趋势延续，也可能遇到假突破。' : 'Enter above the prior N-day high and exit below the prior low. Tests trend continuation and is exposed to false breakouts.',
    bollinger: zh ? '收盘低于均线减 2 倍标准差时入场，回到均线时退出。用于检验价格回归，持续下跌时风险较高。' : 'Enter below the moving average minus two standard deviations. Exit at the average. Tests mean reversion and can struggle in downtrends.',
  };
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify({ settings, result })); } catch { /* Persistence is optional. */ }
  }, [settings, result]);

  async function run(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !valid || isIndex) return;
    const parameters = valid;
    setBusy(true);
    setError('');
    try {
      const history = await stocksApi.getHistory(parameters.symbol, 'daily', parameters.days + Math.ceil((parameters.period + 2) * 7 / 5) + 14, true);
      const output = runRuleBacktest(history.data, parameters);
      if (!output.report) {
        setError(zh ? `收到 ${output.available} 根有效日线，当前策略至少需要 ${output.minimum} 根。` : `Received ${output.available} valid bars. This strategy needs ${output.minimum}.`);
      } else {
        setResult({ settings: parameters, report: output.report, source: history.source ?? null });
      }
    } catch {
      setError(zh ? '行情请求失败，请检查代码或数据源后重试。' : 'Price request failed. Check the symbol or provider and retry.');
    } finally {
      setBusy(false);
    }
  }

  const field = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-foreground';
  return <section className="my-3 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">{zh ? '策略实验' : 'Strategy lab'}</h2>
      <Link to="/chat?workflow=backtest" state={{ skillDraft: strategyDiscussionPrompt(resolveQuoteSymbol(settings.symbol) ?? '', zh) }} className="btn-secondary text-sm"><MessageSquareText className="size-4 text-primary" aria-hidden="true" />{zh ? '与 AI 讨论策略' : 'Discuss with AI'}</Link>
    </div>
    {draft && <p role="status" className="mt-2 text-sm text-secondary-text">{zh ? '已导入策略草稿。请核对参数，再手动运行。' : 'Draft imported. Review the inputs, then run it manually.'}</p>}
    <p className="mt-2 text-sm leading-6 text-secondary-text">{zh ? '选一只股票或 ETF，设定策略和区间。用真实日线模拟，比较收益、风险和成本。' : 'Choose a stock or ETF, a rule and a window. Compare return, risk and cost using daily prices.'}</p>
    {!settings.symbol && !rule && <button type="button" className="min-h-11 text-sm font-medium text-primary hover:underline"
      onClick={() => setSettings({ ...defaults, symbol: 'SPY', rule: 'bollinger' })}>
      {zh ? '载入示例 · SPY 布林带回归' : 'Load an example · SPY Bollinger'}
    </button>}
    <form className="mt-4 space-y-4" onSubmit={run}>
      <div className="grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-3">
        <label className="col-span-2 min-w-0 text-sm lg:col-span-1">{zh ? '回测标的' : 'Symbol'}<input required placeholder="SPY / AAPL / 600519" className={field} value={settings.symbol} onChange={e => setSettings({ ...settings, symbol: e.target.value })} /></label>
        <label className="text-sm">{zh ? '策略' : 'Strategy'}<select aria-label={zh ? '策略' : 'Strategy'} required className={field} value={rule} onChange={e => setSettings({ ...settings, rule: e.target.value as Settings['rule'] })}>
          <option value="">{zh ? '选择策略' : 'Choose a strategy'}</option>{Object.entries(strategyNames).map(([id, name]) => <option key={id} value={id}>{name[index]}</option>)}
        </select></label>
        <label className="text-sm">{zh ? '回测区间' : 'Test window'}<select className={field} value={settings.days} onChange={e => setSettings({ ...settings, days: Number(e.target.value) })}>{ruleDays.map(value => <option key={value} value={value}>{value} {zh ? '日' : 'days'}</option>)}</select></label>
      </div>
      <details className="group rounded-lg border border-border">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
          <SlidersHorizontal className="size-4 shrink-0 text-primary" aria-hidden="true" /><span className="flex-1">{zh ? '策略参数与成本' : 'Parameters and costs'}</span>
          <span className="text-xs tabular-nums text-secondary-text">{Number.isFinite(fee) ? `${fee}%` : '—'}</span>
          <ChevronDown className="size-4 shrink-0 text-secondary-text transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="panel-enter grid min-w-0 grid-cols-2 gap-2.5 border-t border-border p-3 lg:grid-cols-3">
          <label className="min-w-0 text-sm">{zh ? '单边成本 (%)' : 'Cost per side (%)'}<input className={field} type="number" required min={0} max={5} step={0.01} value={Number.isFinite(fee) ? fee : ''} onChange={e => setSettings({ ...settings, fee: e.target.valueAsNumber })} /></label>
          {rule && <label className="min-w-0 text-sm">{rule === 'breakout' ? (zh ? '区间长度' : 'Channel length') : rule === 'bollinger' ? (zh ? '布林带周期' : 'Bollinger window') : (zh ? '均线周期' : 'MA length')}<select className={field} value={period} onChange={e => setSettings({ ...settings, period: Number(e.target.value) })}>{rulePeriods.map(value => <option key={value}>{value}</option>)}</select></label>}
          {rule === 'ma-cross' && <label className="min-w-0 text-sm">{zh ? '短均线周期' : 'Short MA'}<select className={field} value={short} onChange={e => setSettings({ ...settings, short: Number(e.target.value) })}>{ruleShortPeriods.map(value => <option key={value}>{value}</option>)}</select></label>}
          <p className="col-span-full text-xs leading-5 text-secondary-text">{zh ? '买入和卖出各扣一次，可合并填写手续费及估计滑点。' : 'Charged on both entry and exit. Include fees and estimated slippage.'}</p>
        </div>
      </details>
      {rule && <p className="text-sm leading-6 text-secondary-text">{descriptions[rule]}</p>}
      {isIndex && <p className="text-sm text-secondary-text">{zh ? '请选择可交易的股票或 ETF。指数可在大盘页查看。' : 'Choose a tradable stock or ETF. Index charts are in Markets.'}</p>}
      {rule === 'ma-cross' && short >= period && <p className="text-sm text-danger">{zh ? '短均线周期必须小于长均线。' : 'The short MA must be smaller.'}</p>}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={!valid || isIndex} isLoading={busy} loadingText={zh ? '读取行情并计算…' : 'Loading and simulating…'}>
        <span className="action-icon"><FlaskConical className="size-4" aria-hidden="true" /></span>
        {zh ? '运行策略回测' : 'Run strategy backtest'}
      </Button>
    </form>
    {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    {result && <RuleBacktestReport key={`${result.settings.symbol}-${result.settings.rule}`}
      run={result} name={strategyNames[result.settings.rule][index]} zh={zh} />}
  </section>;
}
