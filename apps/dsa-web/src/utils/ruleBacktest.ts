import type { StockBar } from '../api/stocks';
import type { StrategyDraft } from './strategyDraft';

const DAY_MS = 86_400_000;
const INITIAL_NAV = 100;

export function validDailyBars(raw: StockBar[]) {
  return [...new Map(raw.filter(bar =>
    /^\d{4}-\d{2}-\d{2}$/.test(bar.date) && Number.isFinite(Date.parse(bar.date))
    && [bar.open, bar.high, bar.low, bar.close].every(value => Number.isFinite(value) && value > 0)
    && bar.high >= Math.max(bar.open, bar.close) && bar.low <= Math.min(bar.open, bar.close)
    && (bar.volume == null || bar.volume > 0),
  ).map(bar => [bar.date, bar])).values()].sort((a, b) => a.date.localeCompare(b.date));
}

function mean(bars: StockBar[]) {
  return bars.reduce((sum, bar) => sum + bar.close, 0) / bars.length;
}

export function shouldHold(bars: StockBar[], i: number, settings: StrategyDraft, invested: boolean) {
  const close = bars[i - 1].close;
  const window = bars.slice(i - settings.period, i);
  const average = mean(window);
  switch (settings.rule) {
    case 'ma-cross':
      return mean(bars.slice(i - settings.short, i)) > average;
    case 'breakout': {
      const prior = bars.slice(i - 1 - settings.period, i - 1);
      return invested ? close >= Math.min(...prior.map(row => row.low)) : close > Math.max(...prior.map(row => row.high));
    }
    case 'bollinger': {
      if (invested) return close < average;
      const deviation = Math.sqrt(window.reduce((sum, bar) => sum + (bar.close - average) ** 2, 0) / window.length);
      return close < average - 2 * deviation;
    }
    default:
      return close > average;
  }
}

type Execution = { signalDate: string; date: string; side: 'buy' | 'sell'; open: number; cost: number; roundTripReturn: number | null };

function simulate(bars: StockBar[], start: number, settings: StrategyDraft, costPerSide: number) {
  const rate = costPerSide / 100;
  let cash = INITIAL_NAV;
  let units = 0;
  let peak = INITIAL_NAV;
  let peakDate = bars[start].date;
  let maxDrawdown = 0;
  let drawdownPeriod: [string, string] | null = null;
  let entryCapital = 0;
  let investedDays = 0;
  const executions: Execution[] = [];
  const closedReturns: number[] = [];
  const curve: { date: string; nav: number; benchmark: number; drawdown: number }[] = [];
  const benchmarkUnits = INITIAL_NAV / (bars[start].open * (1 + rate));
  for (let i = start; i < bars.length; i++) {
    const bar = bars[i];
    const hold = shouldHold(bars, i, settings, units > 0);
    const signalDate = bars[i - 1].date;
    if (hold && units === 0) {
      entryCapital = cash;
      units = cash / (bar.open * (1 + rate));
      executions.push({ signalDate, date: bar.date, side: 'buy', open: bar.open, cost: units * bar.open * rate, roundTripReturn: null });
      cash = 0;
    } else if (!hold && units > 0) {
      const cost = units * bar.open * rate;
      cash = units * bar.open - cost;
      const roundTripReturn = 100 * (cash / entryCapital - 1);
      executions.push({ signalDate, date: bar.date, side: 'sell', open: bar.open, cost, roundTripReturn });
      closedReturns.push(roundTripReturn);
      units = 0;
    }
    if (units > 0) investedDays++;
    const nav = cash + units * bar.close;
    if (nav >= peak) {
      peak = nav;
      peakDate = bar.date;
    }
    const drawdown = 100 * (nav / peak - 1);
    if (drawdown < maxDrawdown) {
      maxDrawdown = drawdown;
      drawdownPeriod = [peakDate, bar.date];
    }
    curve.push({ date: bar.date, nav, benchmark: benchmarkUnits * bar.close, drawdown });
  }
  const last = curve[curve.length - 1];
  return {
    curve, executions, maxDrawdown, drawdownPeriod,
    netReturn: last.nav - INITIAL_NAV,
    benchmarkReturn: last.benchmark - INITIAL_NAV,
    closedTrades: closedReturns.length,
    winRate: closedReturns.length ? 100 * closedReturns.filter(value => value > 0).length / closedReturns.length : null,
    exposure: 100 * investedDays / curve.length,
    costs: executions.reduce((sum, fill) => sum + fill.cost, 0),
    openPosition: units > 0,
  };
}

export function runRuleBacktest(raw: StockBar[], settings: StrategyDraft) {
  const bars = validDailyBars(raw);
  const warmup = settings.period + (settings.rule === 'breakout' ? 1 : 0);
  const minimum = warmup + 1;
  if (bars.length < minimum) return { available: bars.length, minimum, report: null };

  const cutoff = Date.parse(bars[bars.length - 1].date) - (settings.days - 1) * DAY_MS;
  const windowStart = bars.findIndex(bar => Date.parse(bar.date) >= cutoff);
  const start = Math.max(warmup, windowStart);
  const report = simulate(bars, start, settings, settings.fee);
  const stress = settings.fee > 0 ? simulate(bars, start, settings, settings.fee * 2) : null;
  const coveredDays = Math.round((Date.parse(bars[bars.length - 1].date) - Date.parse(bars[start].date)) / DAY_MS) + 1;
  return {
    available: bars.length, minimum,
    report: { ...report, coveredDays, shortHistory: start > windowStart || coveredDays < settings.days - 7,
      stressReturn: stress?.netReturn ?? null },
  };
}

export type RuleBacktestReport = NonNullable<ReturnType<typeof runRuleBacktest>['report']>;
