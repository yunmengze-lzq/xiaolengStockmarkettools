import { Check, Languages, Monitor } from 'lucide-react';
import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { useUiLanguage } from '../contexts/UiLanguageContext';

import { COLOR_THEMES } from '../components/theme/uiThemes';

export default function AppearancePage() {
  const { language, setLanguage } = useUiLanguage();
  const { theme, setTheme } = useTheme();
  const zh = language === 'zh';

  useEffect(() => {
    document.title = zh ? '界面偏好 · 小冷行情' : 'Appearance · Xiaoleng Markets';
  }, [zh]);

  return <div className="mx-auto max-w-3xl space-y-3 px-1 pb-6 sm:space-y-5 sm:pb-10">
    <h1 className="px-2 py-2 text-xl font-semibold sm:text-2xl">{zh ? '界面偏好' : 'Appearance'}</h1>

    <section className="rounded-xl border border-border bg-card p-3 sm:p-5" aria-labelledby="appearance-theme-title">
      <h2 id="appearance-theme-title" className="text-lg font-semibold text-foreground">{zh ? '主题' : 'Theme'}</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3" role="group" aria-label={zh ? '界面配色' : 'Color palettes'}>
        {COLOR_THEMES.map((option) => {
          const Icon = option.icon;
          const selected = theme === option.id;
          return (
            <button key={option.id} type="button" aria-pressed={selected} onClick={() => setTheme(option.id)} className="theme-choice group">
              <span className="grid size-8 shrink-0 place-items-center rounded-md" style={{ backgroundColor: option.surface, color: option.accent }} aria-hidden="true">
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{zh ? option.zh : option.en}</span>
              {selected && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
            </button>
          );
        })}
        <button type="button" aria-pressed={theme === 'system'} onClick={() => setTheme('system')} className="theme-choice col-span-2">
          <Monitor className="size-4 shrink-0 text-current" aria-hidden="true" />
          <span className="flex-1">{zh ? '跟随系统' : 'Follow system'}</span>
          {theme === 'system' && <Check className="size-4 text-primary" aria-hidden="true" />}
        </button>
      </div>
    </section>

    <section className="rounded-xl border border-border bg-card p-3 sm:p-5" aria-labelledby="appearance-language-title">
      <h2 id="appearance-language-title" className="text-lg font-semibold text-foreground">{zh ? '界面语言' : 'Language'}</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">
        {(['zh', 'en'] as const).map(option => (
          <button key={option} type="button" aria-pressed={language === option} onClick={() => setLanguage(option)} className="theme-choice">
            <Languages className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{option === 'zh' ? '简体中文' : 'English'}</span>
            {language === option && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </section>
  </div>;
}
