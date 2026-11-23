import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Layers3, Plus, Search, Sparkles, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { agentApi, type SkillCreateRequest, type SkillInfo } from '../api/agent';
import { useUiLanguage } from '../contexts/UiLanguageContext';
import { useAgentChatStore } from '../stores/agentChatStore';
import { ResearchCapabilityTabs } from '../components/layout/ResearchCapabilityTabs';

const EMPTY_DRAFT: SkillCreateRequest = { id: '', name: '', description: '', instructions: '', category: 'framework' };
const CATEGORIES = ['all', 'trend', 'pattern', 'reversal', 'framework'] as const;

export default function SkillCenterPage() {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const navigate = useNavigate();
  const [symbol, setSymbol] = useState('SPY');
  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<SkillCreateRequest>(EMPTY_DRAFT);
  const [selected, setSelected] = useState<SkillInfo | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const catalog = (await agentApi.getSkills()).skills;
      setSkills(catalog);setSelected(current=>current ?? catalog[0] ?? null);
    } catch {
      setError(zh ? '技能目录加载失败，请检查 Agent 服务。' : 'Could not load skills. Check the agent service.');
    } finally {
      setLoading(false);
    }
  }, [zh]);
  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => skills.filter((skill) => {
    const matchesCategory = category === 'all' || skill.category === category;
    const text = `${skill.name} ${skill.id} ${skill.description}`.toLowerCase();
    return matchesCategory && text.includes(query.trim().toLowerCase());
  }), [skills, category, query]);

  const labels: Record<string, string> = zh
    ? { all: '全部', trend: '趋势', pattern: '形态', reversal: '反转', framework: '研究框架' }
    : { all: 'All', trend: 'Trend', pattern: 'Pattern', reversal: 'Reversal', framework: 'Framework' };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const created = await agentApi.createSkill({ ...draft, id: draft.id.trim(), name: draft.name.trim(), description: draft.description.trim(), instructions: draft.instructions.trim() });
      setCreating(false);
      setDraft(EMPTY_DRAFT);
      setSelected(created);
      setCategory('all');
      setQuery('');
      await load();
    } catch (caught) {
      const detail = typeof caught === 'object' && caught !== null && 'response' in caught
        ? (caught as { response?: { status?: number } }).response?.status : undefined;
      setError(detail === 409
        ? (zh ? '这个技能 ID 已存在，请换一个。' : 'This skill ID already exists. Choose another.')
        : (zh ? '保存失败，请检查字段或服务状态。' : 'Could not save. Check the fields or service status.'));
    } finally {
      setSaving(false);
    }
  };

  const openInChat = (skill: SkillInfo) => {
    const chat = useAgentChatStore.getState();
    chat.startNewChat();
    chat.setSelectedSkillIds([skill.id]);
    navigate('/chat',{state:{skillDraft: zh ? `用「${skill.name}」分析 ${symbol.trim()}，列出依据、风险和失效条件。` : `Analyze ${symbol.trim()} using ${skill.name}. Include evidence, risks and invalidation.`}});
  };

  return <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
    <ResearchCapabilityTabs />
    <header className="overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--primary))]">Research / Skills</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{zh ? 'Skill 中心' : 'Skill center'}</h1>
          <p className="mt-2 text-sm leading-6 text-secondary-text">{zh ? '选一个 Skill，点“用此技能问股”，再输入股票和问题，回答就会按这套方法分析。创建时填写名称、唯一 ID 和判断规则，例如“比较近 20 日成交量，列出证据，数据不足时说明原因”。' : 'Choose a skill, open it in chat and ask about a stock. To create one, enter a name, unique ID and rules, such as comparing 20 days of volume and reporting missing evidence.'}</p>
        </div>
        <button type="button" onClick={() => { setCreating(true); setSelected(null); setError(''); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-4 text-sm font-semibold text-[hsl(var(--primary-foreground))] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--primary))]"><Plus className="h-4 w-4" />{zh ? '创建技能' : 'Create skill'}</button>
      </div>
      <div className="mt-6 flex flex-wrap gap-3 border-t border-border/70 pt-4 text-xs text-secondary-text">
        <span className="inline-flex items-center gap-1.5"><Layers3 className="h-4 w-4" />{zh ? `可用技能 ${skills.length} 个` : `${skills.length} available skills`}</span>
        <span className="inline-flex items-center gap-1.5"><BookOpen className="h-4 w-4" />{zh ? `个人技能 ${skills.filter((skill) => skill.source === 'custom').length} 个` : `${skills.filter((skill) => skill.source === 'custom').length} personal skills`}</span>
      </div>
    </header>

    {error && <div role="alert" className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-foreground">{error}</div>}

    <div className="grid gap-5 min-[1160px]:grid-cols-[minmax(0,1fr)_330px]">
      <section className={`min-w-0 overflow-hidden rounded-2xl border border-border bg-card ${selected || creating ? 'hidden min-[1160px]:block' : ''}`} aria-label={zh ? '技能目录' : 'Skill catalog'}>
        <div className="space-y-3 border-b border-border/70 p-4 sm:p-5">
          <div className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3"><Search className="h-4 w-4 text-muted-text" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={zh ? '搜索技能' : 'Search skills'} placeholder={zh ? '搜索名称、ID 或用途' : 'Search name, ID or purpose'} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-text" /></div>
          <div className="flex gap-1 overflow-x-auto pb-1" role="group" aria-label={zh ? '技能分类' : 'Skill categories'}>{CATEGORIES.map((value) => <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)} className={`min-h-10 shrink-0 rounded-lg px-3 text-xs font-medium ${category === value ? 'bg-[hsl(var(--primary)/0.13)] text-[hsl(var(--primary))]' : 'text-secondary-text hover:bg-hover hover:text-foreground'}`}>{labels[value]}</button>)}</div>
        </div>
        {loading ? <p className="p-8 text-sm text-secondary-text">{zh ? '正在加载技能…' : 'Loading skills…'}</p> : visible.length === 0 ? <div className="p-10 text-center"><Sparkles className="mx-auto h-7 w-7 text-muted-text" /><p className="mt-3 font-medium text-foreground">{zh ? '没有匹配的技能' : 'No matching skills'}</p><p className="mt-1 text-sm text-secondary-text">{zh ? '换个关键词，或创建自己的技能。' : 'Try another search or create one.'}</p></div> : <div className="grid gap-px bg-border/70 sm:grid-cols-2">{visible.map((skill) => <button key={skill.id} type="button" onClick={() => { setSelected(skill); setCreating(false); }} className={`min-h-36 bg-card p-5 text-left transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[hsl(var(--primary))] ${selected?.id === skill.id ? 'bg-[hsl(var(--primary)/0.06)]' : ''}`}>
          <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-[hsl(var(--primary))]">{labels[skill.category || 'framework'] || skill.category}</span><span className="rounded-md border border-border px-1.5 py-0.5 text-[10px] text-muted-text">{skill.source === 'custom' ? (zh ? '个人' : 'Personal') : (zh ? '内置' : 'Built-in')}</span></div>
          <h2 className="mt-3 text-base font-semibold text-foreground">{skill.name}</h2><p className="mt-1 line-clamp-2 text-sm leading-6 text-secondary-text">{skill.description}</p><p className="mt-3 font-mono text-[11px] text-muted-text">{skill.id}</p>
        </button>)}</div>}
      </section>

      <aside className="h-fit rounded-2xl border border-border bg-card p-5 sm:p-6" aria-label={creating ? (zh ? '创建技能表单' : 'Create skill form') : (zh ? '技能详情' : 'Skill details')}>
        {selected && <button type="button" className="mb-3 min-h-11 text-sm underline min-[1160px]:hidden" onClick={() => setSelected(null)}>{zh ? '← 返回 Skill 列表' : '← Back to skills'}</button>}
        {creating ? <form onSubmit={(event) => void save(event)} className="space-y-4">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-foreground">{zh ? '创建研究技能' : 'Create research skill'}</h2><button type="button" aria-label={zh ? '关闭表单' : 'Close form'} onClick={() => setCreating(false)} className="rounded-lg p-2 text-secondary-text hover:bg-hover"><X className="h-4 w-4" /></button></div>
          <p className="text-xs leading-5 text-secondary-text">{zh ? '技能会保存为个人 YAML 策略，可在问股中选用。请写清输入、判断条件和无效场景。' : 'Saved as a personal YAML strategy for chat. Describe inputs, decision rules and invalidating conditions.'}</p>
          <label className="block text-xs font-medium text-secondary-text">{zh ? '技能名称' : 'Name'}<input required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-[hsl(var(--primary))]" /></label>
          <label className="block text-xs font-medium text-secondary-text">ID <span className="font-normal text-muted-text">a-z, 0-9, _</span><input required minLength={3} maxLength={48} pattern="[a-z][a-z0-9_]{2,47}" value={draft.id} onChange={(event) => setDraft({ ...draft, id: event.target.value })} placeholder="my_trend_method" className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-[hsl(var(--primary))]" /></label>
          <label className="block text-xs font-medium text-secondary-text">{zh ? '分类' : 'Category'}<select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as SkillCreateRequest['category'] })} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"><option value="framework">{labels.framework}</option><option value="trend">{labels.trend}</option><option value="pattern">{labels.pattern}</option><option value="reversal">{labels.reversal}</option></select></label>
          <label className="block text-xs font-medium text-secondary-text">{zh ? '适用场景' : 'Purpose'}<textarea required maxLength={280} rows={2} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} className="mt-1.5 w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm leading-6 text-foreground outline-none focus:border-[hsl(var(--primary))]" /></label>
          <label className="block text-xs font-medium text-secondary-text">{zh ? '分析规则' : 'Analysis rules'}<textarea required minLength={20} maxLength={12000} rows={8} value={draft.instructions} onChange={(event) => setDraft({ ...draft, instructions: event.target.value })} placeholder={zh ? '需要什么数据？如何判断？什么情况下结论失效？' : 'Which data is needed? How do you decide? When does the thesis fail?'} className="mt-1.5 w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm leading-6 text-foreground outline-none focus:border-[hsl(var(--primary))]" /></label>
          <button type="submit" disabled={saving} className="min-h-11 w-full rounded-xl bg-[hsl(var(--primary))] px-4 text-sm font-semibold text-[hsl(var(--primary-foreground))] disabled:opacity-50">{saving ? (zh ? '正在保存…' : 'Saving…') : (zh ? '保存技能' : 'Save skill')}</button>
        </form> : selected ? <div><p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--primary))]">Skill detail</p><h2 className="mt-2 text-lg font-semibold text-foreground">{selected.name}</h2><p className="mt-3 text-sm leading-6 text-secondary-text">{selected.description}</p><dl className="mt-5 space-y-3 border-t border-border/70 pt-5 text-xs"><div className="flex justify-between gap-3"><dt className="text-muted-text">ID</dt><dd className="font-mono text-foreground">{selected.id}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-text">{zh ? '分类' : 'Category'}</dt><dd className="text-foreground">{labels[selected.category || 'framework'] || selected.category}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-text">{zh ? '来源' : 'Source'}</dt><dd className="text-foreground">{selected.source === 'custom' ? (zh ? '个人技能' : 'Personal') : (zh ? '内置技能' : 'Built-in')}</dd></div></dl><label className="mt-4 block text-sm">{zh?'研究标的':'Symbol'}<input className="mt-1 block w-full rounded border border-border bg-background p-2" value={symbol} onChange={e=>setSymbol(e.target.value)}/></label><button type="button" disabled={!symbol.trim()} onClick={() => openInChat(selected)} className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-elevated px-4 text-sm font-medium text-foreground hover:bg-hover">{zh ? '用此技能问股' : 'Use in chat'}<ArrowRight className="h-4 w-4" /></button>
          <button type="button" onClick={() => navigate('/alerts?skill=' + encodeURIComponent(selected.id))} className="mt-2 min-h-11 w-full rounded-xl border border-border px-4 text-sm hover:bg-hover">{zh ? '用此 Skill 起草告警' : 'Draft an alert with this skill'}</button>
          </div> : <div><Sparkles className="h-7 w-7 text-[hsl(var(--primary))]" /><h2 className="mt-4 text-lg font-semibold text-foreground">{zh ? '选择一个技能' : 'Select a skill'}</h2><p className="mt-2 text-sm leading-6 text-secondary-text">{zh ? '查看用途与来源，再带入问股。创建的个人技能不会覆盖内置策略。' : 'Review its purpose and source, then use it in chat. Personal skills do not overwrite built-ins.'}</p></div>}
      </aside>
    </div>
  </div>;
}
