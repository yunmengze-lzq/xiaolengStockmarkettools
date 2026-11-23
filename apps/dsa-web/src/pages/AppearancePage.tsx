import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { useUiLanguage } from '../contexts/UiLanguageContext';

const themes = [
  { id: 'dark', zh: '深色 · 黑金', en: 'Dark · black and gold', icon: Moon },
  { id: 'light', zh: '浅色 · 白红', en: 'Light · white and red', icon: Sun },
  { id: 'system', zh: '跟随系统', en: 'Follow system', icon: Monitor },
] as const;

export default function AppearancePage() {
  const { language, setLanguage } = useUiLanguage();
  const { theme, setTheme } = useTheme();
  const zh = language === 'zh';

  useEffect(() => {
    document.title = zh ? '界面偏好 - DSA' : 'Appearance - DSA';
  }, [zh]);

  return <div className="mx-auto max-w-5xl space-y-5 pb-10">
    <header className="rounded-2xl border border-border bg-card p-5 sm:p-7">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--primary))]">System / Appearance</p>
      <h1 className="mt-2 text-2xl font-semibold text-foreground">{zh ? '界面偏好' : 'Appearance'}</h1>
      <p className="mt-2 text-sm leading-6 text-secondary-text">{zh ? '调整此设备上的阅读方式。切换后立即生效。' : 'Choose how this workspace looks on this device. Changes apply immediately.'}</p>
    </header>

    <section className="rounded-2xl border border-border bg-card p-5 sm:p-7" aria-labelledby="appearance-theme-title">
      <h2 id="appearance-theme-title" className="text-lg font-semibold text-foreground">{zh ? '主题' : 'Theme'}</h2>
      <p className="mt-1 text-sm text-secondary-text">{zh ? '黑金适合暗光环境；白红适合明亮环境。' : 'Dark for low light; light for bright surroundings.'}</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {themes.map((option) => {
          const Icon = option.icon;
          const selected = (theme || 'system') === option.id;
          return <button key={option.id} type="button" aria-pressed={selected} onClick={() => setTheme(option.id)} className={`flex min-h-24 items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--primary))] ${selected ? 'border-[hsl(var(--primary)/0.55)] bg-[hsl(var(--primary)/0.08)]' : 'border-border bg-elevated hover:bg-hover'}`}>
            <Icon className="h-5 w-5 shrink-0 text-[hsl(var(--primary))]" />
            <span className="flex-1 text-sm font-medium text-foreground">{zh ? option.zh : option.en}</span>
            {selected && <Check className="h-4 w-4 text-[hsl(var(--primary))]" aria-hidden="true" />}
          </button>;
        })}
      </div>
    </section>

    <section className="rounded-2xl border border-border bg-card p-5 sm:p-7" aria-labelledby="appearance-language-title">
      <h2 id="appearance-language-title" className="text-lg font-semibold text-foreground">{zh ? '界面语言' : 'Language'}</h2>
      <p className="mt-1 text-sm text-secondary-text">{zh ? '仅影响界面文案，不改动报告原文。' : 'Changes interface labels without rewriting existing reports.'}</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {(['zh', 'en'] as const).map((option) => <button key={option} type="button" aria-pressed={language === option} onClick={() => setLanguage(option)} className={`flex min-h-16 items-center justify-between rounded-xl border px-4 text-left text-sm font-medium text-foreground transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--primary))] ${language === option ? 'border-[hsl(var(--primary)/0.55)] bg-[hsl(var(--primary)/0.08)]' : 'border-border bg-elevated hover:bg-hover'}`}>{option === 'zh' ? '简体中文' : 'English'}{language === option && <Check className="h-4 w-4 text-[hsl(var(--primary))]" aria-hidden="true" />}</button>)}
      </div>
    </section>
  </div>;
}
