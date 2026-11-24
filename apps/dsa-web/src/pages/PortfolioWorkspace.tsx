import { lazy } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useUiLanguage } from '../contexts/UiLanguageContext';

const Holdings = lazy(() => import('./PortfolioPage'));
const Alerts = lazy(() => import('./AlertsPage'));
const Signals = lazy(() => import('./DecisionSignalsPage'));

export default function PortfolioWorkspace() {
  const { search } = useLocation();
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const view = new URLSearchParams(search).get('view');
  const selected = view === 'alerts' || view === 'signals' ? view : 'holdings';
  const tabs = [
    ['holdings', '/portfolio', zh ? '持仓' : 'Holdings'],
    ['alerts', '/portfolio?view=alerts', zh ? '告警规则' : 'Alerts'],
    ['signals', '/portfolio?view=signals', zh ? '研究信号' : 'Research signals'],
  ] as const;
  return <div className="min-w-0">
    <nav className="mb-2 flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1 sm:mb-3" aria-label={zh ? '持仓与跟踪' : 'Portfolio tracking'}>
      {tabs.map(([key, path, label]) => <Link key={key} to={path} aria-current={selected === key ? 'page' : undefined} className={`flex min-h-11 items-center rounded-lg px-2.5 text-xs sm:px-3 sm:text-sm ${selected === key ? 'bg-hover font-semibold text-primary' : 'text-secondary-text'}`}>{label}</Link>)}
    </nav>
    {selected === 'alerts' ? <Alerts /> : selected === 'signals' ? <Signals /> : <Holdings />}
  </div>;
}
