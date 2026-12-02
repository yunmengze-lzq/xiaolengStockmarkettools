import { describe, expect, it } from 'vitest';
import type { StockBar } from '../../api/stocks';
import { runRuleBacktest } from '../ruleBacktest';
import type { StrategyDraft } from '../strategyDraft';

describe('rule backtest', () => {
  const settings: StrategyDraft = { symbol: 'SPY', rule: 'bollinger', days: 90, period: 10, short: 5, fee: 1 };
  const bars: StockBar[] = [100, 100, 100, 100, 100, 100, 100, 100, 100, 80, 100, 100].map((close, i) => {
    const open = i === 10 ? 85 : i === 11 ? 105 : close;
    return { date: `2026-01-${String(i + 1).padStart(2, '0')}`, open, close, high: Math.max(open, close), low: Math.min(open, close), volume: 100 };
  });

  it('fills both signals at the next open and applies each side’s cost', () => {
    const report = runRuleBacktest(bars, settings).report!;
    expect(report.executions.map(fill => [fill.signalDate, fill.date, fill.side, fill.open])).toEqual([
      ['2026-01-10', '2026-01-11', 'buy', 85],
      ['2026-01-11', '2026-01-12', 'sell', 105],
    ]);
    expect(report.netReturn).toBeCloseTo(100 * (105 * 0.99 / (85 * 1.01) - 1));
    expect(report.stressReturn).toBeLessThan(report.netReturn);
    expect(report.closedTrades).toBe(1);
    expect(report.shortHistory).toBe(true);
  });

  it('skips a non-trading bar and reports insufficient warmup', () => {
    const insufficient = runRuleBacktest([...bars.slice(0, 10), { ...bars[10], volume: 0 }], settings);
    expect(insufficient).toEqual({ available: 10, minimum: 11, report: null });
  });
});
