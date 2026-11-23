import { useState } from 'react';
import { ArrowRight, Bell, Bot, BriefcaseBusiness, ChartNoAxesCombined, Database, Gauge, Layers3, Newspaper, Search, Settings2, Sparkles, Waypoints } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUiLanguage } from '../contexts/UiLanguageContext';

type Bi = { zh: string; en: string };
type Feature = { name: Bi; highlight: Bi; setup: Bi; path: string; icon: LucideIcon };
type Stage = { id: string; number: string; name: Bi; intro: Bi; features: Feature[] };
const b = (zh: string, en: string): Bi => ({ zh, en });
const feature = (name: Bi, highlight: Bi, setup: Bi, path: string, icon: LucideIcon): Feature => ({ name, highlight, setup, path, icon });
const stages: Stage[] = [
  { id: 'start', number: '01', name: b('建立工作台', 'Set up'), intro: b('先准备数据、模型和观察范围，再跑第一份报告。', 'Prepare data, a model, and a watchlist before the first report.'), features: [
    feature(b('模型设置', 'Model settings'), b('DeepSeek 等模型直连，控制分析使用的模型和参数。', 'Connect DeepSeek or another model directly and control its parameters.'), b('填写 API Key、模型和端点；保存后发起分析。', 'Enter API key, model, and endpoint, then save.'), '/settings?category=ai_model', Settings2),
    feature(b('数据中心', 'Data Center'), b('看市场数据集的来源、质量和最近成功时间。', 'Inspect source, quality, and last success for market datasets.'), b('先检查能力概览；密钥和来源在“接入与配置 → 数据源”中调整。', 'Inspect capabilities; change keys and providers in Connections & config → Data sources.'), '/data', Database),
    feature(b('首页与自选', 'Home & watchlist'), b('个股分析、自选、今日任务和历史报告在一个工作区联动。', 'Stock analysis, watchlist, today’s tasks, and report history work together.'), b('添加一只股票或 ETF，选择策略并运行一次分析。', 'Add a stock or ETF, choose a strategy, and run analysis.'), '/', ChartNoAxesCombined),
  ] },
  { id: 'research', number: '02', name: b('发现与研究', 'Discover & research'), intro: b('从事件和候选标的出发，逐层核对行情、图线和 AI 判断。', 'Move from events and candidates to charts and AI opinions.'), features: [
    feature(b('资讯', 'Intelligence'), b('按市场阅读消息，查看来源和时间。', 'Read market news with source and timestamp.'), b('在系统的“新闻订阅”选择出版机构，试读并保存，再到资讯页查看。', 'Preview and save a publisher in News subscriptions, then read the feed here.'), '/intelligence', Newspaper),
    feature(b('选股', 'Screening'), b('按策略条件筛选市场，生成研究候选。', 'Screen markets by strategy conditions to find candidates.'), b('在接入与配置中启用选股，确认市场与筛选条件。', 'Enable screening in Connections & config and select market and conditions.'), '/screening', Search),
    feature(b('趋势与 AI 建议', 'Price & AI signals'), b('从报告查看价格趋势，再检查建议、风险和观察条件。', 'Review price history, AI signals, risks, and watch conditions.'), b('先运行个股分析，并核对行情与建议的时点。', 'Run a stock analysis and verify the data timestamps.'), '/decision-signals', ChartNoAxesCombined),
    feature(b('问股与回测', 'Chat & backtest'), b('追问研究论点，并用历史数据检查策略。', 'Follow up on a thesis and inspect strategy history.'), b('问股需要模型；回测先明确策略、窗口和评价指标。', 'Chat needs a model; define strategy, window, and metrics for backtests.'), '/chat', Sparkles),
  ] },
  { id: 'monitor', number: '03', name: b('持仓与推送', 'Monitor & notify'), intro: b('持仓与候选分开管理；先测试渠道，再启用提醒。', 'Track positions apart from candidates; test delivery before alerts.'), features: [
    feature(b('持仓', 'Portfolio'), b('记录账户、交易、现金流水和组合风险。', 'Track accounts, trades, cash flows, and portfolio risk.'), b('先建账户，再录入持仓或导入交易。', 'Create an account, then enter positions or import trades.'), '/portfolio', BriefcaseBusiness),
    feature(b('通知渠道', 'Delivery channels'), b('报告、告警和系统错误可以分别路由并测试。', 'Route and test reports, alerts, and system errors separately.'), b('“企业微信”是群 Webhook；个人微信 OpenClaw 主动推送尚未接通。', 'WeCom is a group webhook; proactive personal WeChat delivery is not connected.'), '/settings?category=notification', Bell),
    feature(b('告警中心', 'Alert Center'), b('管理规则、触发历史和每次通知尝试。', 'Manage rules, trigger history, and delivery attempts.'), b('测试渠道、创建规则，并确认后台调度正在运行。', 'Test a channel, create a rule, and confirm the scheduler is running.'), '/alerts', Bell),
  ] },
  { id: 'extend', number: '04', name: b('扩展与对账', 'Extend & audit'), intro: b('基础流程跑通后，自定义方法、组合视角并核对模型消耗。', 'Customize methods, combine perspectives, and audit usage after the basics work.'), features: [
    feature(b('Skill 中心', 'Skill Center'), b('选择现有分析技巧，或创建自己的研究技能。', 'Choose built-in techniques or create a personal research skill.'), b('填写技能 ID、用途和指令，分析时再选择使用。', 'Enter skill ID, purpose, and instructions, then select it for research.'), '/skills', Layers3),
    feature(b('Agent 中心', 'Agent Center'), b('多个研究角色独立分析，综合共识与分歧。', 'Run independent perspectives and synthesize agreements and differences.'), b('至少选两位角色，提出具体问题；会产生多次模型请求。', 'Choose at least two roles and a specific question; this makes multiple model calls.'), '/agents', Bot),
    feature(b('Token 用量', 'Token usage'), b('按模型和调用类型查看输入、输出 Token 与最近记录。', 'Inspect prompt and completion tokens by model and call type.'), b('先运行一次分析或问股，再与服务商后台对账。', 'Run analysis or chat, then compare with the provider dashboard.'), '/usage', Gauge),
  ] },
];

export default function GuidePage() {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const [active, setActive] = useState(stages[0].id);
  const stage = stages.find((item) => item.id === active) ?? stages[0];
  const text = (value: Bi) => zh ? value.zh : value.en;
  return <div className="mx-auto max-w-6xl space-y-5 pb-12">
    <header className="rounded-2xl border border-border bg-card p-5 sm:p-8">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--primary))]"><Waypoints className="h-4 w-4" />{zh ? '工作台地图' : 'Workspace map'}</p>
      <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{zh ? '从第一只股票，到可追踪的研究流程' : 'From your first stock to a repeatable research workflow'}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-secondary-text">{zh ? '按阶段探索。每个板块都有亮点、配置方法和入口；第一次使用只需要完成第一阶段。' : 'Explore by stage. Every feature shows what it does, what to configure, and where to go.'}</p>
      <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-secondary-text">{stages.map((item, index) => <div key={item.id} className="flex items-center gap-2"><span className="rounded-lg border border-border bg-elevated px-3 py-2">{text(item.name)}</span>{index < stages.length - 1 && <ArrowRight className="h-3.5 w-3.5" />}</div>)}</div>
    </header>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="tablist" aria-label={zh ? '使用阶段' : 'Workflow stages'}>
      {stages.map((item) => <button key={item.id} id={`guide-tab-${item.id}`} type="button" role="tab" aria-controls="guide-stage-panel" aria-selected={active === item.id} onClick={() => setActive(item.id)} className={`min-h-20 rounded-xl border p-4 text-left transition-colors ${active === item.id ? 'border-[hsl(var(--primary)/0.55)] bg-[hsl(var(--primary)/0.1)] text-foreground' : 'border-border bg-card text-secondary-text hover:bg-hover'}`}><span className="text-xs font-semibold tracking-[0.15em] text-[hsl(var(--primary))]">{item.number}</span><span className="mt-2 block text-sm font-semibold">{text(item.name)}</span></button>)}
    </div>
    <section id="guide-stage-panel" role="tabpanel" aria-labelledby={`guide-tab-${active}`} className="rounded-2xl border border-border bg-card p-5 sm:p-7">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--primary))]">{stage.number} / 04</p><h2 className="mt-2 text-xl font-semibold text-foreground">{text(stage.name)}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-secondary-text">{text(stage.intro)}</p>
      <div className="mt-6 grid gap-3 md:grid-cols-2">{stage.features.map((item) => { const Icon = item.icon; return <article key={item.path} className="flex min-w-0 flex-col rounded-xl border border-border bg-elevated p-5"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[hsl(var(--primary)/0.3)] bg-[hsl(var(--primary)/0.08)] text-[hsl(var(--primary))]"><Icon className="h-5 w-5" /></div><h3 className="font-semibold text-foreground">{text(item.name)}</h3></div><p className="mt-4 text-sm leading-6 text-foreground">{text(item.highlight)}</p><div className="mt-3 flex-1 rounded-lg border border-border/70 bg-card/75 p-3 text-xs leading-6 text-secondary-text"><span className="font-semibold text-[hsl(var(--primary))]">{zh ? '具体配置 · ' : 'Setup · '}</span>{text(item.setup)}</div><Link to={item.path} className="mt-4 inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-[hsl(var(--primary))] hover:underline">{zh ? '打开板块' : 'Open feature'}<ArrowRight className="h-4 w-4" /></Link></article>; })}</div>
    </section>
    <aside className="rounded-2xl border border-border bg-card p-5 text-sm leading-7 text-secondary-text sm:p-6"><h2 className="font-semibold text-foreground">{zh ? '能力边界与界面偏好' : 'Limits and appearance'}</h2><p className="mt-2">{zh ? '资讯汇总不保证重大消息无遗漏；个人微信主动推送、期权分析和 IBKR 交易尚未接通。主题和界面语言在“系统 → 界面偏好”切换。' : 'The news feed does not guarantee complete coverage. Proactive personal WeChat, options analysis, and IBKR trading are not connected. Theme and language are under System → Appearance.'}</p></aside>
  </div>;
}
