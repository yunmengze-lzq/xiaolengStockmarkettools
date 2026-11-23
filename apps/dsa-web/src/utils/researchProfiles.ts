export type Profile = { id: string; name: string; focus: string; skillId: string; custom?: boolean };
export const STORAGE_KEY = 'dsa-agent-profiles-v1';
export const TEMPLATES: Profile[] = [
  { id: 'trend', name: '趋势研究员', focus: '检查价格趋势、量价关系、关键支撑与趋势失效条件。', skillId: 'bull_trend' },
  { id: 'fundamental', name: '基本面研究员', focus: '检查业务、财报、估值与业绩兑现风险；证据不足时明确说明。', skillId: 'growth_quality' },
  { id: 'event', name: '事件研究员', focus: '检查公告、财报、监管与重大宏观事件，区分已证实事实和媒体推测。', skillId: 'event_driven' },
  { id: 'risk', name: '风险反方', focus: '优先寻找反例、仓位风险、信息缺口与可能推翻投资假设的事件。', skillId: '' },
];

export function loadProfiles(): Profile[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is Profile => typeof item === 'object' && item !== null
      && typeof item.id === 'string' && typeof item.name === 'string'
      && typeof item.focus === 'string' && typeof item.skillId === 'string')
      .slice(0, 20);
  } catch { return []; }
}

