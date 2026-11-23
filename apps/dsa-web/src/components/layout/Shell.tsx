import type React from 'react';
import { useEffect, useState } from 'react';
import { Home, Menu, Newspaper, BriefcaseBusiness } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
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

      <div className="mx-auto flex min-h-screen w-full max-w-[1920px] px-3 py-3 sm:px-4 sm:py-4 lg:px-5">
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

        <main className="min-h-0 min-w-0 flex-1 pb-24 lg:pb-0 lg:pl-3">
          {window.location.hostname === 'appassets.androidplatform.net' && <p role="status" className="mb-3 rounded-lg border border-border bg-card px-3 py-2 text-xs text-secondary-text">{language === 'zh' ? '离线试用 · SPY、AAPL、600519 为模拟行情。账户、资讯和 AI 需连接服务。' : 'Offline preview · SPY, AAPL and 600519 use synthetic data. Connect a server for accounts, news and AI.'}</p>}
          <WorkspaceTabs />
          {children ?? <Outlet />}
        </main>
      </div>

      <nav aria-label={language === 'zh' ? '手机快捷导航' : 'Mobile navigation'} className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {([
          ['/', Home, language === 'zh' ? '首页' : 'Home'],
          ['/intelligence', Newspaper, language === 'zh' ? '资讯' : 'News'],
          ['/portfolio', BriefcaseBusiness, language === 'zh' ? '持仓' : 'Portfolio'],
        ] as const).map(([path, Icon, label]) => <NavLink key={path} end to={path} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-1 text-xs ${isActive ? 'text-[hsl(var(--primary))]' : 'text-secondary-text'}`}><Icon className="h-5 w-5" />{label}</NavLink>)}
        <button type="button" aria-expanded={mobileOpen} aria-label={t('layout.openNav')} onClick={() => setMobileOpen(true)} className="flex min-h-14 flex-col items-center justify-center gap-1 text-xs text-secondary-text"><Menu className="h-5 w-5" />{language === 'zh' ? '更多' : 'More'}</button>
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
