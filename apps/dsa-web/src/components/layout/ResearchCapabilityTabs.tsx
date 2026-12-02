import { Bot, Wrench } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

export function ResearchCapabilityTabs() {
  const zh = useUiLanguage().language === 'zh';
  return <nav aria-label={zh ? '研究能力' : 'Research tools'} className="workspace-subnav sm:w-fit sm:min-w-72">
    {([
      ['/skills', Wrench, zh ? 'Skill 中心' : 'Skill center'],
      ['/agents', Bot, zh ? 'Agent 中心' : 'Agent center'],
    ] as const).map(([path, Icon, label]) => <NavLink key={path} to={path} className="workspace-subnav-link">
      <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
    </NavLink>)}
  </nav>;
}
