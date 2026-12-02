import { lazy } from 'react';
import { Activity, Bell, Wallet } from 'lucide-react';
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
    ['holdings', '/portfolio', zh ? '持仓' : 'Holdings', Wallet],
    ['alerts', '/portfolio?view=alerts', zh ? '告警规则' : 'Alerts', Bell],
    ['signals', '/portfolio?view=signals', zh ? '研究信号' : 'Signals', Activity],
  ] as const;
  return <div className="min-w-0">
    <nav className="workspace-subnav mb-3 lg:w-fit lg:min-w-80" aria-label={zh ? '持仓与跟踪' : 'Portfolio tracking'}>
      {tabs.map(([key, path, label, Icon]) => <Link key={key} to={path} aria-current={selected === key ? 'page' : undefined} className="workspace-subnav-link">
        <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
      </Link>)}
    </nav>
    {selected === 'alerts' ? <Alerts /> : selected === 'signals' ? <Signals /> : <Holdings />}
  </div>;
}
