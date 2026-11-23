import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { UiTextKey } from '../../i18n/uiText';

const labels: Record<string, UiTextKey> = {
  '/backtest': 'layout.nav.backtest',
  '/intelligence': 'layout.nav.intelligence',
  '/chat': 'layout.nav.chat',
  '/portfolio': 'layout.nav.portfolio',
  '/screening': 'layout.nav.screening',
  '/skills': 'layout.nav.skills',
  '/agents': 'layout.nav.agents',
  '/data': 'layout.nav.dataCenter',
  '/usage': 'layout.nav.usage',
  '/settings': 'layout.nav.settings',
  '/alerts': 'layout.nav.alerts',
  '/decision-signals': 'layout.nav.decisionSignals',
};
const storageKey = 'dsa.workspace-tabs';

function readTabs(): string[] {
  try {
    const tabs: unknown = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
    return Array.isArray(tabs) ? tabs.filter((path): path is string =>
      typeof path === 'string' && (Object.hasOwn(labels, path) || /^\/stocks\/[\w.%^=-]+$/.test(path) || path === '/?workspace=market'),
    ) : [];
  } catch {
    return [];
  }
}

export function WorkspaceTabs() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { language, t } = useUiLanguage();
  const zh = language === 'zh';
  const [tabs, setTabs] = useState(readTabs);
  const selected = useRef<HTMLAnchorElement>(null);
  const active = pathname === '/' && new URLSearchParams(search).get('workspace') === 'market'
    ? '/?workspace=market' : pathname;
  const trackable = Object.hasOwn(labels, active) || active.startsWith('/stocks/') || active === '/?workspace=market';
  const visible = trackable && !tabs.includes(active) ? [...tabs, active] : tabs;

  useEffect(() => {
    if (trackable) queueMicrotask(() => setTabs(previous => previous.includes(active) ? previous : [...previous, active]));
    selected.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [active, trackable]);

  useEffect(() => { sessionStorage.setItem(storageKey, JSON.stringify(tabs)); }, [tabs]);

  function close(path: string) {
    const remaining = visible.filter(tab => tab !== path);
    setTabs(remaining);
    if (path === active) navigate(remaining[visible.indexOf(path) - 1] ?? remaining[0] ?? '/', { replace: true });
  }

  if (!visible.length) return null;
  return <nav aria-label={zh ? '已打开的页面' : 'Open pages'} className="mb-3 flex gap-1.5 overflow-x-auto border-b border-border pb-2">
    {['/', ...visible].map(path => {
      const label = path === '/' ? (zh ? '个股' : 'Stocks') : path === '/?workspace=market'
        ? (zh ? '大盘' : 'Markets') : labels[path] ? t(labels[path]) : decodeURIComponent(path.slice('/stocks/'.length));
      const current = active === path;
      return <div key={path} className={`flex shrink-0 items-center rounded-lg border text-sm ${current ? 'border-primary/40 bg-hover text-foreground' : 'border-transparent text-secondary-text'}`}>
        <Link to={path} ref={current ? selected : undefined} aria-current={current ? 'page' : undefined} className="flex min-h-11 items-center px-3">{label}</Link>
        {path !== '/' && <button type="button" onClick={() => close(path)} aria-label={zh ? `关闭 ${label}` : `Close ${label}`} className="flex h-11 w-10 items-center justify-center rounded-r-lg hover:bg-hover"><X className="h-4 w-4" /></button>}
      </div>;
    })}
  </nav>;
}
