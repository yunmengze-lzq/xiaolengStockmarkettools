import React, { useState } from 'react';
import { Activity, BarChart3, Bell, Bot, BriefcaseBusiness, ChevronDown, Database, Gauge, Home, Layers3, LogOut, MessageSquareQuote, Newspaper, Palette, Search, Settings2, Waypoints } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAgentChatStore } from '../../stores/agentChatStore';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import type { UiTextKey } from '../../i18n/uiText';
import { cn } from '../../utils/cn';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { StatusDot } from '../common/StatusDot';

type SidebarNavProps = {
  collapsed?: boolean;
  onNavigate?: () => void;
  variant?: 'default' | 'rail';
};

type NavItem = {
  key: string;
  labelKey: UiTextKey;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badge?: 'completion';
};

const NAV_ITEMS: NavItem[] = [
  { key: 'home', labelKey: 'layout.nav.home', to: '/', icon: Home, exact: true },
  { key: 'guide', labelKey: 'layout.nav.guide', to: '/guide', icon: Waypoints },
  { key: 'chat', labelKey: 'layout.nav.chat', to: '/chat', icon: MessageSquareQuote, badge: 'completion' },
  { key: 'skills', labelKey: 'layout.nav.skills', to: '/skills', icon: Layers3 },
  { key: 'screening', labelKey: 'layout.nav.screening', to: '/screening', icon: Search },
  { key: 'portfolio', labelKey: 'layout.nav.portfolio', to: '/portfolio', icon: BriefcaseBusiness },
  { key: 'decision-signals', labelKey: 'layout.nav.decisionSignals', to: '/decision-signals', icon: Activity },
  { key: 'backtest', labelKey: 'layout.nav.backtest', to: '/backtest', icon: BarChart3 },
  { key: 'alerts', labelKey: 'layout.nav.alerts', to: '/alerts', icon: Bell },
  { key: 'intelligence', labelKey: 'layout.nav.intelligence', to: '/intelligence', icon: Newspaper },
  { key: 'data', labelKey: 'layout.nav.dataCenter', to: '/data', icon: Database },
  { key: 'usage', labelKey: 'layout.nav.usage', to: '/usage', icon: Gauge },
  { key: 'appearance', labelKey: 'layout.appearance', to: '/appearance', icon: Palette },
  { key: 'settings', labelKey: 'layout.nav.settings', to: '/settings', icon: Settings2 },
];

const NAV_GROUPS = [
  { key: 'market', labelKey: 'layout.nav.group.market' as UiTextKey, icon: Search, items: ['intelligence', 'screening'] },
  { key: 'research', labelKey: 'layout.nav.group.research' as UiTextKey, icon: Bot, items: ['chat', 'decision-signals', 'backtest', 'skills'] },
  { key: 'monitor', labelKey: 'layout.nav.group.monitor' as UiTextKey, icon: BriefcaseBusiness, items: ['portfolio', 'alerts'] },
  { key: 'system', labelKey: 'layout.nav.group.system' as UiTextKey, icon: Settings2, items: ['appearance', 'settings', 'data', 'usage'] },
];

function itemMatchesPath(item: NavItem, path: string): boolean {
  return item.to === path || (item.key === 'skills' && path === '/agents');
}

function groupForPath(path: string): string | null {
  return NAV_GROUPS.find((group) => group.items.some((key) => {
    const item = NAV_ITEMS.find((candidate) => candidate.key === key);
    return item ? itemMatchesPath(item, path) : false;
  }))?.key ?? null;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({ collapsed = false, onNavigate, variant = 'default' }) => {
  const { authEnabled, logout } = useAuth();
  const location = useLocation();
  const { t } = useUiLanguage();
  const completionBadge = useAgentChatStore((state) => state.completionBadge);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [groupSelection, setGroupSelection] = useState(() => ({ path: location.pathname, group: groupForPath(location.pathname) }));
  const openGroup = groupSelection.path === location.pathname ? groupSelection.group : groupForPath(location.pathname);
  const isRail = variant === 'rail';
  const itemBaseClass = cn(
    'group relative flex h-[var(--nav-item-height)] w-full items-center overflow-hidden rounded-xl border border-transparent text-sm leading-none text-secondary-text transition-colors',
    isRail
      ? 'justify-center gap-2.5 px-2'
      : collapsed
        ? 'justify-center px-0'
        : 'gap-3 px-[var(--nav-item-padding-x)]'
  );
  const itemInteractiveClass = cn(
    itemBaseClass,
    'hover:bg-[var(--nav-hover-bg)] hover:text-foreground'
  );
  const itemActiveClass = 'border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] font-medium text-[hsl(var(--primary))]';
  const itemIconClass = cn(isRail ? 'h-[18px] w-[18px]' : 'h-5 w-5', 'shrink-0');
  const itemLabelClass = cn('truncate', isRail ? 'text-center' : '');

  return (
    <div className={cn('flex min-h-0 w-full flex-col', isRail ? '' : 'h-full')}>
      <div
        className={cn(
          'flex shrink-0 items-center',
          isRail ? 'mb-5 justify-center gap-2 pt-1' : 'mb-6 gap-3 border-b border-border/70 px-1 pb-5 pt-1',
          collapsed || isRail ? 'justify-center' : ''
        )}
      >
        <div className={cn('relative shrink-0 overflow-hidden border border-[var(--nav-active-border)] bg-card shadow-[0_12px_28px_var(--nav-brand-shadow)]', isRail ? 'h-9 w-9 rounded-xl' : 'h-10 w-10 rounded-xl')}>
          <img src="/brand-avatar.png" alt="" className="h-full w-full scale-[1.7] object-cover object-[center_38%]" />
        </div>
        {!collapsed ? (
          <div className="min-w-0"><p className={cn('truncate font-semibold tracking-wide text-foreground', isRail ? 'text-[0.95rem] leading-none' : 'text-sm')}>DSA</p>{!isRail && <p className="mt-0.5 truncate text-[10px] uppercase tracking-[0.16em] text-muted-text">Research</p>}</div>
        ) : null}
      </div>

      <nav className={cn('flex min-h-0 flex-col gap-1.5 overflow-y-auto', isRail ? '' : 'flex-1')} aria-label={t('layout.mainNav')}>
        {(collapsed || isRail ? NAV_ITEMS : NAV_ITEMS.filter((item) => item.key === 'home')).map(({ key, labelKey, to, icon: Icon, exact, badge }) => {
          const label = t(labelKey);
          return (
          <NavLink
            key={key}
            to={to}
            end={exact}
            onClick={onNavigate}
            aria-label={label}
            className={({ isActive }) =>
              cn(
                itemInteractiveClass,
                'shrink-0',
                isActive || itemMatchesPath(NAV_ITEMS.find((item) => item.key === key)!, location.pathname) ? itemActiveClass : ''
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={cn(itemIconClass, isActive ? 'text-[var(--nav-icon-active)]' : 'text-current')} />
                {!collapsed ? <span className={itemLabelClass}>{label}</span> : null}
                {badge === 'completion' && completionBadge ? (
                  <StatusDot
                    tone="info"
                    data-testid="chat-completion-badge"
                    className={cn(
                      'absolute right-3 border-2 border-background shadow-[0_0_10px_var(--nav-indicator-shadow)]',
                      collapsed ? 'right-2 top-2' : ''
                    )}
                    aria-label={t('layout.newChatMessage')}
                  />
                ) : null}
              </>
            )}
          </NavLink>
        );
        })}

        {!collapsed && !isRail && NAV_GROUPS.map((group) => {
          const GroupIcon = group.icon;
          const expanded = openGroup === group.key;
          const active = group.items.some((key) => {
            const item = NAV_ITEMS.find((candidate) => candidate.key === key);
            return item ? itemMatchesPath(item, location.pathname) : false;
          });
          return <div key={group.key} className="shrink-0">
            <button type="button" aria-expanded={expanded} onClick={() => setGroupSelection({ path: location.pathname, group: expanded ? null : group.key })} className={cn(itemInteractiveClass, 'justify-between', active ? 'text-foreground' : '')}>
              <span className="flex min-w-0 items-center gap-3"><GroupIcon className={itemIconClass} /><span className="truncate">{t(group.labelKey)}</span></span><ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', expanded ? 'rotate-180' : '')} />
            </button>
            {expanded && <div className="mt-1 space-y-1 border-l border-border/70 pl-3 ml-[1.55rem]">{group.items.map((key) => {
              const item = NAV_ITEMS.find((candidate) => candidate.key === key);
              if (!item) return null;
              const ItemIcon = item.icon;
              return <NavLink key={item.key} to={item.to} onClick={onNavigate} aria-label={t(item.labelKey)} className={({ isActive }) => cn(itemInteractiveClass, 'shrink-0 gap-2.5 px-2.5 text-[13px]', isActive || itemMatchesPath(item, location.pathname) ? itemActiveClass : '')}>
                <ItemIcon className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">{t(item.labelKey)}</span>
                {item.badge === 'completion' && completionBadge && <StatusDot tone="info" data-testid="chat-completion-badge" className="ml-auto" aria-label={t('layout.newChatMessage')} />}
              </NavLink>;
            })}</div>}
          </div>;
        })}

      </nav>

      <div className="mt-1.5 flex shrink-0 flex-col gap-1.5">
        {!collapsed && !isRail ? (
          <>
            <NavLink to="/guide" onClick={onNavigate} className={({ isActive }) => cn(itemInteractiveClass, isActive ? itemActiveClass : '')}>
              <Waypoints className={itemIconClass} /><span className={itemLabelClass}>{t('layout.nav.guide')}</span>
            </NavLink>
          </>
        ) : (
          null
        )}
      </div>

      {authEnabled ? (
        <button
          type="button"
          onClick={() => setShowLogoutConfirm(true)}
          className={cn(
            itemInteractiveClass,
            'shrink-0',
            isRail ? 'mt-1.5' : 'mt-5'
          )}
        >
          <LogOut className={itemIconClass} />
          {!collapsed ? <span className={itemLabelClass}>{t('layout.logout')}</span> : null}
        </button>
      ) : null}

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title={t('layout.logoutTitle')}
        message={t(/^\/settings\/?$/.test(location.pathname) ? 'layout.logoutSettingsMessage' : 'layout.logoutMessage')}
        confirmText={t('layout.logoutConfirm')}
        cancelText={t('common.cancel')}
        isDanger
        onConfirm={() => {
          setShowLogoutConfirm(false);
          onNavigate?.();
          void logout();
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </div>
  );
};
