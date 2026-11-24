import type { MarketReviewApproach, MarketReviewIndicator } from '../../types/analysis';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

const methods = [
  ['balanced', '综合复盘', 'Balanced', '汇总指数、主要变化和待观察事项。', 'Summarize major moves and what to monitor.'],
  ['trend', '趋势对比', 'Trend comparison', '对照指数强弱，找同步与背离。', 'Compare relative strength and divergence.'],
  ['risk', '风险观察', 'Risk review', '关注回撤信号、跨资产表现和风险线索。', 'Look for risk signals across assets and markets.'],
  ['events', '事件驱动', 'Event driven', '按时间线区分已确认事件与可能影响。', 'Separate verified catalysts from possible effects.'],
] as const;
const evidence = [
  ['breadth', '涨跌家数与成交额', 'Breadth and turnover'],
  ['sectors', '板块与主题', 'Sectors and themes'],
  ['news', '新闻与公告', 'News and announcements'],
  ['gold', '黄金期货', 'Gold futures'],
  ['us10y', '美国十年期国债收益率', 'US 10-year Treasury yield'],
] as const;

const recommended: Record<MarketReviewApproach, MarketReviewIndicator[]> = {
  balanced: ['breadth', 'sectors', 'news'], trend: ['breadth', 'sectors'],
  risk: ['breadth', 'gold', 'us10y'], events: ['news', 'sectors'],
};

export function MarketReviewOptions({ approach, indicators, onChange, disabled }: {
  approach: MarketReviewApproach;
  indicators: MarketReviewIndicator[];
  onChange: (approach: MarketReviewApproach, indicators: MarketReviewIndicator[]) => void;
  disabled: boolean;
}) {
  const zh = useUiLanguage().language === 'zh';
  const current = methods.find(item => item[0] === approach);

  return <fieldset disabled={disabled} className="min-w-0 space-y-3 rounded-lg border border-border bg-background p-3">
    <label className="block text-sm font-semibold">{zh ? '分析方法' : 'Approach'}
      <select className="input-surface mt-1.5 block min-h-11 w-full rounded-lg px-3 sm:max-w-xs" value={approach} onChange={event => {
        const next = event.target.value as MarketReviewApproach;
        onChange(next, recommended[next]);
      }}>
        {methods.map(([id, label, en]) => <option key={id} value={id}>{zh ? label : en}</option>)}
      </select>
    </label>
    <p className="text-xs text-secondary-text">{current?.[zh ? 3 : 4]}</p>
    <div role="group" aria-label={zh ? '纳入报告的指标' : 'Evidence included in report'} className="grid gap-1.5 border-t border-border pt-2 sm:grid-cols-2 xl:grid-cols-3">
      <span className="flex min-h-11 items-center rounded-md px-2 text-sm font-medium">{zh ? '主要指数（始终保留）' : 'Major indices (always included)'}</span>
      {evidence.map(([id, label, en]) => <label key={id} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-2 text-sm">
        <input type="checkbox" checked={indicators.includes(id)} className="h-4 w-4 shrink-0 accent-primary" onChange={event => onChange(approach, event.target.checked ? [...indicators, id] : indicators.filter(item => item !== id))} />{zh ? label : en}
      </label>)}
    </div>
    <p className="text-xs leading-relaxed text-secondary-text">{zh ? '切换方法会重设推荐项，可继续勾选。各市场数据覆盖不同；黄金和美债为跨市场日线参考。' : 'Changing the approach resets recommended choices. Coverage varies by market; gold and yields are cross-market daily references.'}</p>
  </fieldset>;
}
