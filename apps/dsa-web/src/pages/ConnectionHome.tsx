import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dataCapabilityApi } from '../api/dataCapability';
import { intelligenceApi } from '../api/intelligence';
import { useUiLanguage } from '../contexts/UiLanguageContext';

export default function ConnectionHome() {
  const zh = useUiLanguage().language === 'zh';
  const [providers, setProviders] = useState<number[] | null>();
  const [feeds, setFeeds] = useState<number | null>();
  useEffect(() => {
    let active = true;
    dataCapabilityApi.getOverview().then(({ providers: rows }) => {
      if (active) setProviders([rows.filter(p => p.configured).length, rows.length, rows.filter(p => p.status === 'ok').length]);
    }).catch(() => { if (active) setProviders(null); });
    intelligenceApi.listSources().then(result => {
      if (active) setFeeds(result.total);
    }).catch(() => { if (active) setFeeds(null); });
    return () => { active = false; };
  }, []);
  const pending = zh ? '正在读取状态…' : 'Loading status…';
  const failed = zh ? '状态读取失败' : 'Status unavailable';
  const tasks = [
    [zh ? '生成第一份研究报告' : 'Generate a research report', zh ? '准备模型服务商的密钥，在模型渠道中填写端点、模型名和密钥。保存后回首页输入股票代码并运行分析。' : 'Enter your provider endpoint, model and API key. Save, then run an analysis on Home.', 'ai_model', zh ? '配置模型' : 'Set up model', '/', zh ? '打开分析台' : 'Open workspace'],
    [zh ? '获取行情和历史价格' : 'Get quotes and price history', zh ? '先查看现有来源。需要授权的服务商才需填写对应凭证。保存后打开价格图，并核对数据来源和最近成功时间。' : 'Inspect available providers. Enter credentials for your chosen provider if required, then check price history and source health.', 'data_source', zh ? '配置数据源' : 'Configure providers', '/data', zh ? '查看数据状态' : 'Inspect data status'],
    [zh ? '接收报告和提醒' : 'Receive reports and alerts', zh ? '选择已有账号的通知渠道，填写该渠道的凭证和接收目标。保存后发送测试消息，确认收到再建告警规则。' : 'Choose a channel, enter credentials and recipient, save and send a test before creating a rule.', 'notification', zh ? '配置通知渠道' : 'Configure delivery', '/alerts', zh ? '管理告警' : 'Manage alerts'],
    [zh ? '阅读市场新闻' : 'Read market news', zh ? '选择出版机构或填写订阅地址，试读标题后保存。已抓取的消息会出现在市场资讯。' : 'Choose a publisher or enter a feed URL, preview headlines and save. Fetched articles appear in Intelligence.', '', zh ? '新闻订阅' : 'Manage feeds', '/settings?category=news', ''],
  ];
  return <div className="mx-auto max-w-5xl space-y-5 pb-10">
    <header className="border-b border-border px-2 py-5">
      <h1 className="text-2xl font-semibold">{zh ? '接入与配置' : 'Connections & configuration'}</h1>
      <p className="mt-2 text-sm text-secondary-text">{zh ? '你想用工作台做什么？只需配置对应功能。第一次做个股分析，可以从模型开始。' : 'Choose what you want to do. For your first stock report, start with a model.'}</p>
    </header>
    <div className="grid gap-4 md:grid-cols-2">{tasks.map(([title, hint, category, action, destination]) =>
      <section key={destination} className="flex flex-col rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-2 flex-1 text-sm leading-6 text-secondary-text">{hint}</p>
        {category === 'data_source' && <p className="mt-3 text-sm">{providers === undefined ? pending : providers === null ? failed : zh ? `已配置 ${providers[0]} / ${providers[1]} 个来源，状态正常 ${providers[2]} 个` : `${providers[0]} of ${providers[1]} configured, ${providers[2]} reporting OK`}</p>}
        {!category && <p className="mt-3 text-sm">{feeds === undefined ? pending : feeds === null ? failed : zh ? `已登记 ${feeds} 个订阅源` : `${feeds} registered feeds`}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 border-t border-border pt-2">
          <Link className="inline-flex min-h-11 items-center font-medium text-[hsl(var(--primary))]" to={category ? '/settings?category=' + category : destination}>{action} →</Link>
        </div>
      </section>)}</div>
    <Link className="inline-flex min-h-11 items-center text-sm underline" to="/settings?category=base">{zh ? '全部配置 · 自选股、Agent、回测、定时任务与账户安全' : 'All settings · Watchlist, agents, backtests, schedules and security'}</Link>
  </div>;
}
