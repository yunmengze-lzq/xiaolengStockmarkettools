import { useState } from 'react';
import { Link } from 'react-router-dom';
import { systemConfigApi } from '../../api/systemConfig';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { SetupStatusResponse } from '../../types/systemConfig';

const workflows = [
  { id: 'quote', zh: '报价或 K 线缺失', en: 'Missing quotes or bars', description: ['先查同一代码的报价和日线。缺哪项，再看对应的数据源与备用来源。', 'Check the same symbol’s quote and bars, then review providers for the missing dataset.'], target: ['检查行情', 'Check prices'], hash: '#quote-check' },
  { id: 'news', zh: '资讯没有更新', en: 'News stopped updating', description: ['查看来源的最近抓取时间和失败原因。需要时手动抓取，再到资讯核对是否有新消息。', 'Review the latest fetch and any error. Fetch enabled feeds, then check the news page.'], target: ['查看资讯源', 'Inspect news sources'], hash: '#news-check' },
  { id: 'setup', zh: '报告或推送没跑起来', en: 'Reports or notifications did not run', description: ['先检查模型、存储与通知的配置状态。已有报告可去模型用量核对调用，也可以去告警规则查看触发记录。', 'Check model, storage and notification configuration. Review usage for generated reports or alert rules for delivery history.'], target: ['检查配置', 'Check setup'], hash: '' },
] as const;

export function DataWorkflowCheck() {
  const zh = useUiLanguage().language === 'zh';
  const [issue, setIssue] = useState<(typeof workflows)[number]['id']>('quote');
  const [status, setStatus] = useState<SetupStatusResponse>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const workflow = workflows.find(item => item.id === issue)!;
  const index = zh ? 0 : 1;

  async function checkSetup() {
    setFailed(false); setBusy(true);
    try { setStatus(await systemConfigApi.getSetupStatus()); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <section className="rounded-xl border border-border bg-card p-3 sm:p-5">
    <h2 className="text-lg font-semibold">{zh ? '遇到什么问题？' : 'What needs checking?'}</h2>
    <div className="mt-3 grid gap-2 sm:grid-cols-3" role="group" aria-label={zh ? '选择排查流程' : 'Choose a workflow'}>
      {workflows.map(item => <button type="button" key={item.id} aria-pressed={issue === item.id} onClick={() => setIssue(item.id)} className={`min-h-11 rounded-lg border px-2 text-sm ${issue === item.id ? 'border-primary bg-hover font-semibold text-primary' : 'border-border text-secondary-text hover:bg-hover'}`}>{zh ? item.zh : item.en}</button>)}
    </div>
    <p className="mt-3 text-sm leading-6 text-secondary-text">{workflow.description[index]}</p>
    <div className="mt-2 flex flex-wrap gap-2">
      {workflow.hash ? <a className="btn-secondary inline-flex min-h-11 items-center" href={workflow.hash}>{workflow.target[index]}</a>
        : <button type="button" className="btn-secondary min-h-11" disabled={busy} onClick={() => void checkSetup()}>{busy ? (zh ? '检查中…' : 'Checking…') : workflow.target[index]}</button>}
      {issue === 'quote' && <a className="inline-flex min-h-11 items-center px-2 text-sm text-primary underline" href="#coverage-check" onClick={() => { const coverage = document.getElementById('coverage-check'); if (coverage instanceof HTMLDetailsElement) coverage.open = true; }}>{zh ? '查看数据覆盖和备用来源' : 'View coverage and fallback providers'}</a>}
    </div>
    {issue === 'setup' && <>
      <p className="mt-2 text-xs text-secondary-text">{zh ? '这里只读配置，不调用模型或发送测试消息。' : 'Reads configuration without calling a model or sending a message.'}</p>
      {failed && <p role="alert" className="mt-2 text-sm text-warning">{zh ? '配置检查失败，请重试。' : 'Could not check configuration. Please retry.'}</p>}
      {status && <ul className="mt-2 divide-y divide-border" aria-label={zh ? '配置检查结果' : 'Configuration check results'}>
        {status.checks.map(check => <li key={check.key} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
          <div className="min-w-0 flex-1"><strong>{check.title}</strong><p className="text-xs leading-5 text-secondary-text">{check.message}</p></div>
          <Link className="min-h-10 pt-1 text-xs text-primary underline" to={`/settings?category=${check.category === 'system' ? 'base' : check.category}`}>{zh ? '打开配置' : 'Open settings'}</Link>
        </li>)}
      </ul>}
      <div className="flex flex-wrap gap-x-4 text-sm text-primary"><Link className="inline-flex min-h-11 items-center underline" to="/usage">{zh ? '模型用量' : 'Model usage'}</Link><Link className="inline-flex min-h-11 items-center underline" to="/portfolio?view=alerts">{zh ? '告警与推送记录' : 'Alerts and delivery history'}</Link></div>
    </>}
  </section>;
}
