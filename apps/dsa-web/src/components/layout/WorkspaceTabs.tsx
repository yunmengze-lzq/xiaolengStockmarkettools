import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { UiTextKey } from '../../i18n/uiText';

const labels: Record<string, UiTextKey> = {
  '/backtest': 'layout.nav.backtest',
  '/intelligence': 'layout.nav.intelligence',
  '/portfolio': 'layout.nav.portfolio',
  '/screening': 'layout.nav.screening',
  '/chat': 'layout.nav.chat',
  '/skills': 'layout.nav.skills',
  '/data': 'layout.nav.dataCenter',
  '/usage': 'layout.nav.usage',
  '/settings': 'layout.nav.settings',
};
const storageKey = 'dsa.workspace-tabs';

function readTabs(): string[] {
  try {
    const tabs: unknown = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(tabs)) return [];
    return [...new Set(tabs.filter((path): path is string => typeof path === 'string')
      .map(path => path === '/agents' ? '/skills' : path)
      .filter(path => Object.hasOwn(labels, path) || /^\/stocks\/[\w.%^=-]+$/.test(path) || path === '/?workspace=market'))];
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
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const selected = useRef<HTMLAnchorElement>(null);
  const [researchView, setResearchView] = useState(pathname === '/agents' ? '/agents' : '/skills');
  const quantDiscussion = pathname === '/chat' && new URLSearchParams(search).get('workflow') === 'backtest';
  const active = pathname === '/' && new URLSearchParams(search).get('workspace') === 'market'
    ? '/?workspace=market' : pathname === '/agents' ? '/skills' : quantDiscussion ? '/backtest' : pathname;
  const trackable = Object.hasOwn(labels, active) || active.startsWith('/stocks/') || active === '/?workspace=market';
  const visible = trackable && !tabs.includes(active) ? [...tabs, active] : tabs;

  useEffect(() => {
    if (trackable) queueMicrotask(() => setTabs(previous => previous.includes(active) ? previous : [...previous, active]));
    const tab = selected.current;
    const strip = tab?.parentElement?.parentElement;
    if (tab && strip) {
      const left = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      if (left < 0 || left + tab.offsetWidth > strip.clientWidth) strip.scrollLeft += left;
    }
  }, [active, trackable]);

  useEffect(() => { sessionStorage.setItem(storageKey, JSON.stringify(tabs)); }, [tabs]);
  useEffect(() => {
    if (pathname === '/skills' || pathname === '/agents') queueMicrotask(() => setResearchView(pathname));
  }, [pathname]);

  function target(path: string) {
    return path === '/skills' ? researchView : path;
  }

  function close(path: string) {
    const remaining = visible.filter(tab => tab !== path);
    setTabs(remaining);
    if (path === active) {
      const next = remaining[visible.indexOf(path) - 1] ?? remaining[0] ?? '/';
      navigate(target(next), { replace: true });
    }
  }

  if (!visible.length) return null;
  return <div className="mb-2 lg:mb-3">
    <button type="button" aria-expanded={mobileExpanded} className="min-h-10 cursor-pointer px-2 text-xs text-secondary-text lg:hidden"
      onClick={() => setMobileExpanded(open => !open)}>{zh ? '打开的页面' : 'Open pages'} · {visible.length + 1}</button>
    <nav aria-label={zh ? '已打开的页面' : 'Open pages'} className={`${mobileExpanded ? 'flex' : 'hidden'} min-w-0 gap-1 overflow-x-auto border-b border-border pb-1 sm:gap-1.5 sm:pb-2 lg:flex`}>
    {['/', ...visible].map(path => {
      const label = path === '/' ? (zh ? '首页' : 'Home') : path === '/?workspace=market'
        ? (zh ? '大盘' : 'Markets') : labels[path] ? t(labels[path]) : decodeURIComponent(path.slice('/stocks/'.length));
      const current = active === path;
      return <div key={path} className={`flex shrink-0 items-center rounded-lg border text-sm ${current ? 'border-primary/40 bg-hover text-foreground' : 'border-transparent text-secondary-text'}`}>
        <Link to={target(path)} ref={current ? selected : undefined} aria-current={current ? 'page' : undefined} className="flex min-h-10 items-center px-2 text-xs sm:min-h-11 sm:px-3 sm:text-sm">{label}</Link>
        {path !== '/' && <button type="button" onClick={() => close(path)} aria-label={zh ? `关闭 ${label}` : `Close ${label}`} className="flex h-10 w-9 sm:h-11 sm:w-10 items-center justify-center rounded-r-lg hover:bg-hover"><X className="h-4 w-4" /></button>}
      </div>;
    })}
    </nav>
  </div>;
}
