import type React from 'react';
import { useEffect, useState } from 'react';
import { Home, Menu, Compass, ChartNoAxesCombined, BriefcaseBusiness, ScanSearch, MessageSquareText, Newspaper, FlaskConical, Layers3 } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Drawer } from '../common/Drawer';
import { WorkspaceTabs } from './WorkspaceTabs';
import { SidebarNav } from './SidebarNav';
import { DesktopUpdateIndicator } from './DesktopUpdateIndicator';
import { cn } from '../../utils/cn';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

type ShellProps = {
  children?: React.ReactNode;
};

export const Shell: React.FC<ShellProps> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = false;
  const { language, t } = useUiLanguage();
  const { pathname, search } = useLocation();
  const zh = language === 'zh';
  const marketPaths = ['/screening', '/intelligence'];
  const researchPaths = ['/backtest', '/skills', '/agents'];
  const trackingPaths = ['/portfolio', '/alerts', '/decision-signals'];
  const quantDiscussion = pathname === '/chat' && new URLSearchParams(search).get('workflow') === 'backtest';
  const section = researchPaths.includes(pathname) || quantDiscussion ? 'research'
    : marketPaths.includes(pathname) || pathname === '/chat' ? 'market'
    : trackingPaths.includes(pathname) ? 'tracking' : pathname === '/' || pathname.startsWith('/stocks/') ? 'home' : 'more';
  const sectionPath = quantDiscussion ? '/backtest' : pathname === '/agents' ? '/skills' : pathname;
  const sectionLinks = section === 'market' ? [
    ['/screening', zh ? '选股' : 'Screening', ScanSearch],
    ['/chat', zh ? '问股' : 'Ask', MessageSquareText],
    ['/intelligence', zh ? '市场资讯' : 'News', Newspaper],
  ] as const : section === 'research' ? [
    ['/backtest', zh ? '量化回测' : 'Backtests', FlaskConical], ['/skills', zh ? '研究能力' : 'Research tools', Layers3],
  ] as const : [];
  const destinations = [
    ['home', '/', Home, zh ? '首页' : 'Home'],
    ['market', '/screening', Compass, zh ? '发现机会' : 'Discover'],
    ['research', '/backtest', ChartNoAxesCombined, zh ? '分析研究' : 'Research'],
    ['tracking', '/portfolio', BriefcaseBusiness, zh ? '跟踪管理' : 'Tracking'],
  ] as const;

  useEffect(() => {
    if (!mobileOpen) {
      return undefined;
    }

    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileOpen]);

  return (
    <div className="workspace-shell min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex items-start justify-between px-3">
        <div className="pointer-events-auto ml-auto flex items-center gap-2">
          <DesktopUpdateIndicator />
        </div>
      </div>

      <div className="mx-auto flex min-h-screen w-full max-w-[1920px] px-1.5 py-2 sm:px-4 sm:py-4 lg:px-5">
        <aside
          className={cn(
            'sticky top-3 z-40 hidden shrink-0 flex-col overflow-visible rounded-[1.15rem] border border-[var(--shell-sidebar-border)] bg-card/90 p-3 shadow-soft-card transition-[width] duration-200 lg:flex',
            'max-h-[calc(100vh-1.5rem)] self-start sm:top-4 sm:max-h-[calc(100vh-2rem)]',
            collapsed ? 'w-[64px]' : 'w-[216px]'
          )}
          aria-label={t('layout.desktopSidebar')}
        >
          <SidebarNav collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />
        </aside>

        <main className="min-h-0 min-w-0 flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-3">
          {window.location.hostname === 'appassets.androidplatform.net' && <p role="status" className="mb-3 rounded-lg border border-border bg-card px-3 py-2 text-xs text-secondary-text">{language === 'zh' ? '离线试用 · SPY、AAPL、600519 为模拟行情。账户、资讯和 AI 需连接服务。' : 'Offline preview · SPY, AAPL and 600519 use synthetic data. Connect a server for accounts, news and AI.'}</p>}
          <WorkspaceTabs />
          {sectionLinks.length > 0 && (
            <nav aria-label={section === 'market' ? (zh ? '发现机会' : 'Discover') : (zh ? '分析研究' : 'Research')}
              className="workspace-subnav mb-3 lg:hidden">
              {sectionLinks.map(([path, label, Icon]) => <Link key={path} to={path === sectionPath && pathname === '/agents' ? pathname : path}
                aria-current={sectionPath === path ? 'page' : undefined} className="workspace-subnav-link">
                <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
              </Link>)}
            </nav>
          )}
          {children ?? <Outlet />}
        </main>
      </div>

      <nav aria-label={zh ? '手机快捷导航' : 'Mobile navigation'} className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {destinations.map(([key, path, Icon, label]) => <Link key={key} to={path} aria-current={section === key && !mobileOpen ? 'page' : undefined}
          className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[11px] leading-tight ${section === key && !mobileOpen ? 'font-semibold text-primary' : 'text-secondary-text'}`}><Icon className="h-[18px] w-[18px]" aria-hidden="true" />{label}</Link>)}
        <button type="button" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] ${mobileOpen || section === 'more' ? 'font-semibold text-primary' : 'text-secondary-text'}`}><Menu className="h-[18px] w-[18px]" aria-hidden="true" />{zh ? '更多' : 'More'}</button>
      </nav>

      <Drawer
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={t('layout.navMenu')}
        width="max-w-xs"
        zIndex={90}
        side="left"
      >
        <SidebarNav onNavigate={() => setMobileOpen(false)} />
      </Drawer>
    </div>
  );
};
