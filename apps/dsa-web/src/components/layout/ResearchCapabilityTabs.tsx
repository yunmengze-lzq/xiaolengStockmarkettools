import { NavLink } from 'react-router-dom';
import { useUiLanguage } from '../../contexts/UiLanguageContext';
import { cn } from '../../utils/cn';

export function ResearchCapabilityTabs() {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  return <nav aria-label={zh ? '研究能力' : 'Research capabilities'} className="flex gap-2 rounded-xl border border-border bg-card p-1.5">
    {[
      { to: '/skills', zh: 'Skill 中心', en: 'Analysis skills' },
      { to: '/agents', zh: 'Agent 中心', en: 'Research agents' },
    ].map((tab) => <NavLink key={tab.to} to={tab.to} className={({ isActive }) => cn('flex min-h-11 flex-1 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--primary))]', isActive ? 'bg-[hsl(var(--primary)/0.12)] text-[hsl(var(--primary))]' : 'text-secondary-text hover:bg-hover hover:text-foreground')}>{zh ? tab.zh : tab.en}</NavLink>)}
  </nav>;
}
