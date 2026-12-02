import { resolveQuoteSymbol } from './quoteSymbol';

export const ruleDays = [90, 180, 365, 730];
export const rulePeriods = [5, 10, 20, 30, 60, 120];
export const ruleShortPeriods = [3, 5, 10, 20, 30];
export type Rule = 'price-ma' | 'ma-cross' | 'breakout' | 'bollinger';
export type StrategyDraft = { symbol: string; rule: Rule; days: number; period: number; short: number; fee: number };

export function validateStrategyDraft(input: unknown): StrategyDraft | null {
  if (!input || typeof input !== 'object') return null;
  const { symbol, rule, days, period, short, fee } = input as Partial<StrategyDraft>;
  const code = typeof symbol === 'string' ? resolveQuoteSymbol(symbol) : null;
  if (!code || (rule !== 'price-ma' && rule !== 'ma-cross' && rule !== 'breakout' && rule !== 'bollinger')) return null;
  if (typeof days !== 'number' || !ruleDays.includes(days) || typeof period !== 'number' || !rulePeriods.includes(period)) return null;
  if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0 || fee > 5 || Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-8) return null;
  if (rule === 'ma-cross' && (typeof short !== 'number' || !ruleShortPeriods.includes(short) || short >= period)) return null;
  return { symbol: code, rule, days, period, short: rule === 'ma-cross' ? short! : 5, fee };
}

export function readStrategyDraft(message: string): StrategyDraft | null {
  const blocks = [...message.matchAll(/```(?:json)?\s*({[\s\S]*?})\s*```/gi)];
  for (const text of [...blocks.map(block => block[1]), message.trim()]) {
    try {
      const draft = validateStrategyDraft(JSON.parse(text));
      if (draft) return draft;
    } catch { /* Only accept well-formed JSON. */ }
  }
  return null;
}

export function strategyDiscussionPrompt(symbol: string, zh: boolean) {
  return zh
    ? `我想讨论 ${symbol || '（请填标的，如 QQQ）'} 的可回测策略。请先问清目标、区间及成本，解释取舍。确认后，输出一段 JSON 代码块：{"symbol":"QQQ","rule":"ma-cross","days":365,"period":60,"short":20,"fee":0.1}。rule 只支持 price-ma（价格/均线）、ma-cross（双均线）、breakout（区间突破）、bollinger（布林带回归）；days 只支持 ${ruleDays.join('/')}；period 只支持 ${rulePeriods.join('/')}；短均线只支持 ${ruleShortPeriods.join('/')}，必须小于长均线；fee 是百分数（0–5，最多两位小数）。仅起草，不要编造回测结果。`
    : `Help me draft a backtest for ${symbol || '(enter a symbol, e.g. QQQ)'}. Clarify goals, window and costs first. After confirmation, output a fenced JSON block: {"symbol":"QQQ","rule":"ma-cross","days":365,"period":60,"short":20,"fee":0.1}. Rule: price-ma, ma-cross, breakout or bollinger. Days: ${ruleDays.join('/')}; period: ${rulePeriods.join('/')}; short: ${ruleShortPeriods.join('/')} and below period for ma-cross; fee: percent 0–5, at most two decimals. Draft only; do not invent backtest results.`;
}
