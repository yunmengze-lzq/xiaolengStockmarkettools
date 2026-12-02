import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { RuleBacktestReport as Report } from '../../utils/ruleBacktest';
import type { StrategyDraft } from '../../utils/strategyDraft';

export type RuleBacktestRun = {
  settings: StrategyDraft;
  report: Report;
  source: string | null;
};

const pct = (value: number) => `${value.toFixed(2)}%`;

export function RuleBacktestReport({ run, name, zh }: { run: RuleBacktestRun; name: string; zh: boolean }) {
  const { settings, report, source } = run;
  const [chart, setChart] = useState<'nav' | 'drawdown'>('nav');
  const excess = report.netReturn - report.benchmarkReturn;
  const metrics = [
    [zh ? '策略收益' : 'Strategy return', pct(report.netReturn)],
    [zh ? '买入持有' : 'Buy and hold', pct(report.benchmarkReturn)],
    [zh ? '最大回撤' : 'Max drawdown', pct(report.maxDrawdown)],
    [zh ? '已平仓交易' : 'Closed trades', report.closedTrades],
  ];
  const advice = [
    !report.executions.length
      ? (zh ? '区间内没有触发成交。先核对策略条件，或在其他时间段试跑。' : 'No trades were triggered. Review the rule or try a different period.')
      : null,
    report.shortHistory
      ? (zh ? '实际区间比所选区间短，先核对上市日期、数据覆盖和指标预热。' : 'History covers less than the requested window. Check the listing date, source coverage and indicator warm-up.')
      : (zh ? `策略${excess >= 0 ? '领先' : '落后'}买入持有 ${Math.abs(excess).toFixed(2)} 个百分点。可用同一组参数在包含不同市场环境的区间复核。`
        : `The strategy ${excess >= 0 ? 'led' : 'trailed'} buy and hold by ${Math.abs(excess).toFixed(2)} pp. Repeat with the same parameters across different market conditions.`),
    report.executions.length > 0 && report.closedTrades < 10
      ? (zh ? '已平仓交易少于 10 笔，胜率容易被单笔交易左右。先看成交明细，再延长区间。' : 'Fewer than 10 closed trades. One trade can dominate the win rate. Review the fills and extend the test window.')
      : null,
    report.stressReturn != null && report.netReturn > 0 && report.stressReturn <= 0
      ? (zh ? '成本翻倍后收益降到零或以下。复核手续费、滑点和成交频率。' : 'Doubling cost eliminates the gain. Check fee, slippage and turnover assumptions.')
      : null,
  ].filter(Boolean);
  return <section aria-label={zh ? '策略回测报告' : 'Strategy report'} className="panel-enter mt-5 min-w-0 border-t border-border pt-5">
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 className="break-words text-base font-semibold">{settings.symbol} · {name}</h3>
        <p className="mt-1 flex flex-wrap gap-x-2 text-xs leading-5 text-secondary-text">
          <span>{report.curve[0].date} – {report.curve.at(-1)?.date}</span>
          <span>{report.curve.length} {zh ? '个交易日' : 'sessions'}</span>
          {source && <span>{source}</span>}
        </p>
      </div>
      <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
        {zh ? `含 ${settings.fee}% 单边成本` : `${settings.fee}% cost per side`}
      </span>
    </header>
    <dl className="my-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border/70 sm:grid-cols-4">
      {metrics.map(([label, value], index) => <div key={label} className="min-w-0 bg-surface px-3 py-3">
        <dt className="text-xs leading-5 text-secondary-text">{label}</dt>
        <dd className={`mt-1 text-lg font-semibold tabular-nums sm:text-xl ${index === 0 ? 'text-primary' : 'text-foreground'}`}>{value}</dd>
      </div>)}
    </dl>
    <div className="min-w-0 rounded-xl border border-border bg-surface/70 p-2 sm:p-3">
      <div role="group" aria-label={zh ? '图表类型' : 'Chart type'} className="flex flex-wrap gap-1 pb-2">
        {(['nav', 'drawdown'] as const).map(option => <button type="button" key={option} aria-pressed={chart === option}
          className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${chart === option ? 'bg-primary/12 text-primary' : 'text-secondary-text hover:bg-hover'}`}
          onClick={() => setChart(option)}>
          {option === 'nav' ? (zh ? '净值对比' : 'Equity comparison') : (zh ? '回撤曲线' : 'Drawdown')}
        </button>)}
      </div>
      <figure className="h-52 min-w-0 sm:h-64" aria-label={chart === 'nav'
        ? (zh ? '策略与买入持有净值，起始值 100' : 'Strategy and buy and hold, base 100')
        : (zh ? '从历史净值高点下跌的百分比' : 'Percentage below the prior equity peak')}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={report.curve} margin={{ right: 10, left: 0, top: 6, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" minTickGap={27} tick={{ fontSize: 11, fill: 'hsl(var(--secondary-text))' }} tickFormatter={date => date.slice(5)} />
            <YAxis width={44} domain={chart === 'nav' ? ['auto', 'auto'] : ['auto', 0]}
              tick={{ fontSize: 11, fill: 'hsl(var(--secondary-text))' }} tickFormatter={value => `${value}${chart === 'drawdown' ? '%' : ''}`} />
            <Tooltip formatter={value => chart === 'nav' ? Number(value).toFixed(2) : pct(Number(value))}
              contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {chart === 'nav' ? <>
              <Line name={zh ? '策略' : 'Strategy'} dataKey="nav" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line name={zh ? '买入持有' : 'Buy and hold'} dataKey="benchmark" stroke="hsl(var(--secondary-text))"
                strokeDasharray="4 3" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </> : <Line name={zh ? '回撤' : 'Drawdown'} dataKey="drawdown" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} isAnimationActive={false} />}
          </LineChart>
        </ResponsiveContainer>
      </figure>
      {chart === 'drawdown' && report.drawdownPeriod && <p className="px-2 pb-1 text-xs leading-5 text-secondary-text">
        {zh ? '最大回撤区间' : 'Max drawdown period'} · {report.drawdownPeriod.join(' – ')}
      </p>}
    </div>
    <section className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 sm:p-4">
      <h4 className="text-sm font-semibold">{zh ? '怎么看这份结果' : 'How to read this result'}</h4>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6 text-secondary-text">
        {advice.map(line => <li key={line}>{line}</li>)}
      </ul>
    </section>
    <details className="mt-3 rounded-xl border border-border px-3 sm:px-4">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{zh ? '成本、持仓与计算口径' : 'Costs, exposure and assumptions'}</summary>
      <dl className="grid grid-cols-2 gap-3 border-t border-border py-3 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-secondary-text">{zh ? '成本翻倍收益' : 'Return at double cost'}</dt>
          <dd className="mt-1 tabular-nums">{report.stressReturn == null ? (zh ? '成本设为零' : 'Zero cost') : pct(report.stressReturn)}</dd></div>
        <div><dt className="text-xs text-secondary-text">{zh ? '累计成交成本' : 'Total execution cost'}</dt>
          <dd className="mt-1 tabular-nums">{report.costs.toFixed(2)} {zh ? '净值点' : 'NAV points'}</dd></div>
        <div><dt className="text-xs text-secondary-text">{zh ? '持仓时间占比' : 'Time invested'}</dt><dd className="mt-1 tabular-nums">{pct(report.exposure)}</dd></div>
        <div><dt className="text-xs text-secondary-text">{zh ? '已平仓胜率' : 'Closed-trade win rate'}</dt>
          <dd className="mt-1 tabular-nums">{report.winRate == null ? '—' : pct(report.winRate)}</dd></div>
      </dl>
      <p className="pb-3 text-xs leading-5 text-secondary-text">{zh
        ? `参数 ${settings.rule === 'ma-cross' ? `${settings.short}/` : ''}${settings.period} 个交易日。初始净值 100，收盘确认信号，下一根有效日线开盘模拟成交，期末持仓按收盘估值。买入持有按首日开盘买入并扣同样成本。日线沿用行情源的价格口径。成本为统一比例，可把手续费与估计滑点合并填入。模型使用全仓或空仓的连续份额，实盘最小手数、涨跌停、税费差异及流动性未单独模拟。`
        : `Lookback ${settings.rule === 'ma-cross' ? `${settings.short}/` : ''}${settings.period} sessions. Starts at 100. Signals use the close and fill at the next valid bar’s open. Open holdings are marked at the final close. Buy and hold enters at the first open with the same cost. Prices follow the provider’s conventions. The flat cost can combine fees and estimated slippage. Uses fractional shares and full-or-zero exposure. Lot sizes, price limits, taxes and liquidity are not modeled separately.`}</p>
    </details>
    <details className="mt-3 rounded-xl border border-border px-3 sm:px-4">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {zh ? '成交记录' : 'Executions'} · {report.executions.length}{report.openPosition && (zh ? ' · 期末仍持仓' : ' · Open at end')}
      </summary>
      {report.executions.length ? <div className="max-h-80 overflow-y-auto pb-2">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead className="sticky top-0 bg-card text-secondary-text">
            <tr>
              <th scope="col" className="py-2 text-left">{zh ? '成交 / 信号' : 'Fill / signal'}</th>
              <th scope="col" className="text-left">{zh ? '方向' : 'Side'}</th>
              <th scope="col" className="text-right">{zh ? '开盘价' : 'Open'}</th>
              <th scope="col" className="text-right">{zh ? '平仓收益' : 'Net trade'}</th>
            </tr>
          </thead>
          <tbody>{[...report.executions].reverse().map(execution => <tr key={execution.date} className="border-t border-border">
            <td className="py-2"><time>{execution.date}</time><time className="block text-secondary-text">{execution.signalDate}</time></td>
            <td>{execution.side === 'buy' ? (zh ? '买入' : 'Buy') : (zh ? '卖出' : 'Sell')}</td>
            <td className="text-right">{execution.open.toFixed(2)}</td>
            <td className="text-right">{execution.roundTripReturn == null ? '—' : pct(execution.roundTripReturn)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="pb-3 text-sm text-secondary-text">{zh ? '本区间没有触发成交。' : 'The rule triggered no executions in this window.'}</p>}
    </details>
  </section>;
}
