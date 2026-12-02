import { useState } from 'react';
import { Bell, Bot, BriefcaseBusiness, ChartNoAxesCombined, Database, Gauge, Layers3, Newspaper, Search, Settings2, Sparkles, ArrowUpRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUiLanguage } from '../contexts/UiLanguageContext';

type Bi = { zh: string; en: string };
type Feature = { name: Bi; highlight: Bi; setup: Bi; path: string; icon: LucideIcon };
type Stage = { id: string; number: string; name: Bi; intro: Bi; features: Feature[] };
const b = (zh: string, en: string): Bi => ({ zh, en });
const feature = (name: Bi, highlight: Bi, setup: Bi, path: string, icon: LucideIcon): Feature => ({ name, highlight, setup, path, icon });
const stages: Stage[] = [
  { id: 'start', number: '01', name: b('开始使用', 'Get started'), intro: b('先查一只股票或 ETF；需要 AI 报告时，再配置模型。', 'Check a symbol first. Set up a model when you need an AI report.'), features: [
    feature(b('查行情与图表', 'Quotes and charts'), b('看报价、K 线和数据时间，无需连接模型。', 'See quotes, candles and provider timestamps without a model.'), b('例如：输入 QQQ，看完图表后点「个股分析」。', 'Example: enter QQQ, then use Create a report from its quote.'), '/', ChartNoAxesCombined),
    feature(b('模型设置', 'Model settings'), b('DeepSeek 等模型直连，控制分析使用的模型和参数。', 'Connect DeepSeek or another model directly and control its parameters.'), b('填写 API Key、模型和端点；保存后发起分析。', 'Enter API key, model, and endpoint, then save.'), '/settings?category=ai_model', Settings2),
    feature(b('数据状态', 'Data status'), b('看市场数据集的来源、质量和最近成功时间。', 'Inspect source, quality, and last success for market datasets.'), b('报价或 K 线打不开时，在这里输入股票代码检查。', 'If quotes or charts fail, enter the ticker here to check both.'), '/data', Database),

  ] },
  { id: 'research', number: '02', name: b('发现与研究', 'Discover & research'), intro: b('从事件和候选标的出发，逐层核对行情、图线和 AI 判断。', 'Move from events and candidates to charts and AI opinions.'), features: [
    feature(b('资讯', 'Intelligence'), b('按市场阅读消息，查看来源和时间。', 'Read market news with source and timestamp.'), b('在“新闻订阅”保存来源，再到资讯页查看。外文标题可点「译成中文」。', 'Save a publisher under News subscriptions. Chinese mode offers headline translation.'), '/intelligence', Newspaper),
    feature(b('选股', 'Screening'), b('按策略条件筛选市场，生成研究候选。', 'Screen markets by strategy conditions to find candidates.'), b('选择 A 股、港股或美股。找到候选后，点「问股」继续。', 'Choose A-shares, Hong Kong or US, then open a candidate in Ask.'), '/screening', Search),
    feature(b('问股', 'Ask'), b('选股票或 ETF，再填写具体问题。', 'Choose a stock or ETF and ask a specific question.'), b('例如：输入 NVDA，再问近期走势需要核对哪些数据。', 'Example: select NVDA, then ask which data to check against its recent trend.'), '/chat', Search),
    feature(b('趋势与 AI 建议', 'Price & AI signals'), b('从报告查看价格趋势，再检查建议、风险和观察条件。', 'Review price history, AI signals, risks, and watch conditions.'), b('先运行个股分析，并核对行情与建议的时点。', 'Run a stock analysis and verify the data timestamps.'), '/portfolio?view=signals', ChartNoAxesCombined),
    feature(b('量化回测', 'Backtest'), b('对比策略净值与买入持有。', 'Compare a strategy with buy and hold.'), b('例如：填 QQQ，选 20/60 双均线，核对成本后运行。', 'Example: choose a 20/60 moving-average cross for QQQ and review costs before running.'), '/backtest', Sparkles),
  ] },
  { id: 'monitor', number: '03', name: b('持仓与推送', 'Monitor & notify'), intro: b('持仓与候选分开管理；先测试渠道，再启用提醒。', 'Track positions apart from candidates; test delivery before alerts.'), features: [
    feature(b('持仓', 'Portfolio'), b('记录账户、交易、现金流水和组合风险。', 'Track accounts, trades, cash flows, and portfolio risk.'), b('在「当前持仓 → 补录已有持仓」选择截图导入或手工录入。', 'Under Current holdings, choose Add existing holdings, then a screenshot or manual entry.'), '/portfolio', BriefcaseBusiness),
    feature(b('通知渠道', 'Delivery channels'), b('报告、告警和系统错误可以分别路由并测试。', 'Route and test reports, alerts, and system errors separately.'), b('“企业微信”是群 Webhook；个人微信 OpenClaw 主动推送尚未接通。', 'WeCom is a group webhook; proactive personal WeChat delivery is not connected.'), '/settings?category=notification', Bell),
    feature(b('告警中心', 'Alert Center'), b('管理规则、触发历史和每次通知尝试。', 'Manage rules, trigger history, and delivery attempts.'), b('测试渠道、创建规则，并确认后台调度正在运行。', 'Test a channel, create a rule, and confirm the scheduler is running.'), '/portfolio?view=alerts', Bell),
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
  return <div className="mx-auto max-w-5xl space-y-3 pb-8 sm:space-y-5">
    <header className="rounded-xl border border-border bg-card p-4 sm:p-6">
      <h1 className="text-xl font-semibold sm:text-3xl">{zh ? '使用指引' : 'Quick start'}</h1>
      <p className="mt-2 text-sm leading-6 text-secondary-text">{zh ? '先查行情、再做研究、最后跟踪。点下面的阶段，查看做法和入口。' : 'Check the market, research, then track. Pick a stage for a short walkthrough.'}</p>
    </header>
    <nav className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" aria-label={zh ? '使用阶段' : 'Workflow stages'}>
      {stages.map(item => <button key={item.id} type="button" aria-controls="guide-stage-panel" aria-pressed={item.id === active} onClick={() => setActive(item.id)} className={`flex min-h-11 items-center gap-2 rounded-lg border p-2 text-left text-sm sm:px-3 ${active === item.id ? 'border-primary bg-hover font-semibold text-primary' : 'border-border bg-card text-secondary-text hover:bg-hover'}`}><span aria-hidden="true" className="text-xs tabular-nums">{item.number}</span>{text(item.name)}</button>)}
    </nav>
    <section id="guide-stage-panel" className="rounded-xl border border-border bg-card p-3 sm:p-5" aria-labelledby="guide-stage-title">
      <h2 id="guide-stage-title" className="text-lg font-semibold">{text(stage.name)}</h2>
      <p className="mb-3 mt-1 text-sm text-secondary-text">{text(stage.intro)}</p>
      <div className="divide-y divide-border">
        {stage.features.map(item => { const Icon = item.icon; return <article key={item.path} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 py-2.5 sm:gap-x-3">
          <Icon aria-hidden="true" className="mt-3 h-5 w-5 text-primary" />
          <div>
            <h3><Link to={item.path} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline">{text(item.name)}<ArrowUpRight aria-hidden="true" className="h-4 w-4 text-primary" /></Link></h3>
            <p className="text-sm leading-6 text-secondary-text">{text(item.highlight)}</p>
            <p className="text-sm leading-6 text-secondary-text">{text(item.setup)}</p>
          </div>
        </article>; })}
      </div>
    </section>
    <p className="px-1 text-xs text-secondary-text">{zh ? '主题与语言可以在' : 'Find theme and language under'} <Link to="/appearance" className="inline-flex min-h-11 items-center text-primary underline">{zh ? '界面偏好' : 'Appearance'}</Link> {zh && '调整。'}</p>
  </div>;
}
