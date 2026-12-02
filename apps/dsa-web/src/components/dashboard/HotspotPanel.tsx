import { ChevronDown, Clock3, Flame, RefreshCw } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { Button } from '../common/Button';

type HotspotPanelProps = {
  title: string;
  open: boolean;
  onToggle: () => void;
  onRefresh: () => void;
  refreshLabel: string;
  refreshingLabel: string;
  busy: boolean;
  disabled?: boolean;
  children: ReactNode;
};

export function HotspotPanel({ title, open, onToggle, onRefresh, refreshLabel, refreshingLabel, busy, disabled, children }: HotspotPanelProps) {
  return <section className="@container min-w-0 rounded-xl border border-border bg-card px-3 sm:px-4">
    <div className="flex flex-wrap items-center gap-x-3">
      <button type="button" disabled={disabled} onClick={onToggle} aria-expanded={open}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold disabled:opacity-50">
        <Flame className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="flex-1">{title}</span>
        <ChevronDown className={`size-4 shrink-0 text-secondary-text transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <Button size="sm" variant="secondary" className="h-auto min-h-11 whitespace-nowrap text-xs"
        isLoading={busy} loadingText={refreshingLabel} disabled={disabled} onClick={onRefresh}>
        <RefreshCw className="size-4 shrink-0" aria-hidden="true" />{refreshLabel}
      </Button>}
    </div>
    {open && <div className="space-y-2 border-t border-border pb-3 pt-2">{children}</div>}
  </section>;
}

export function HotspotGrid({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-2 @min-[38rem]:grid-cols-2">{children}</div>;
}

type HotspotCardProps = {
  name: string;
  index: number;
  icon: ComponentType<{ className?: string }>;
  badge: { label: string; className: string };
  value: ReactNode;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
};

export function HotspotCard({ name, index, icon: Icon, badge, value, selected, onSelect, children }: HotspotCardProps) {
  return <button type="button" aria-expanded={selected} onClick={onSelect}
    className={`min-w-0 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${selected
      ? 'border-primary/65 bg-primary/9' : 'border-border/80 bg-card hover:border-primary/45 hover:bg-hover'}`}>
    <div className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-2">
        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${index < 3
          ? 'bg-primary text-primary-foreground' : 'bg-surface text-secondary-text'}`}>{index + 1}</span>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <span className="block break-words text-sm font-bold leading-snug text-foreground">{name}</span>
          <span className={`mt-1 inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}>{badge.label}</span>
        </div>
      </div>
      <span className="shrink-0 text-xl font-black tabular-nums leading-none text-primary">{value}</span>
    </div>
    <div className="mt-2 grid gap-1 break-words text-xs leading-5 text-secondary-text">{children}</div>
  </button>;
}

export function HotspotDetailPanel({ title, description, actions, children }: {
  title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode;
}) {
  return <section aria-label={title} className="min-w-0 rounded-xl border border-primary/30 bg-surface/80 p-3 @min-[38rem]:col-span-2 sm:p-4">
    <header className="space-y-2">
      <div className="min-w-0 break-words">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description && <div className="mt-1 space-y-1 text-xs leading-5 text-secondary-text">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
    <div className="mt-3 space-y-3">{children}</div>
  </section>;
}

export function HotspotStockRow({ name, code, badge, metrics, actions }: {
  name: string; code: string; badge?: ReactNode; metrics: ReactNode; actions?: ReactNode;
}) {
  return <li className="min-w-0 space-y-1.5 rounded-lg border border-border/70 bg-card/80 px-3 py-2.5">
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-semibold text-foreground">{name}</span>
      <span className="text-xs tabular-nums text-secondary-text">{code}</span>
      {badge && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">{badge}</span>}
    </div>
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs leading-5 text-secondary-text">{metrics}</div>
    {actions && <div className="flex flex-wrap items-center gap-x-3">{actions}</div>}
  </li>;
}

export const hotspotStockActionClass = 'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary';

export function HotspotTimeline({ title, children }: { title: string; children: ReactNode }) {
  return <section>
    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-secondary-text">
      <Clock3 className="size-3.5 text-primary" aria-hidden="true" />{title}
    </h4>
    <div className="relative space-y-2 pl-4 before:absolute before:bottom-3 before:left-[5px] before:top-2 before:w-px before:bg-border">
      {children}
    </div>
  </section>;
}

export function HotspotTimelineEntry({ date, title, children }: { date: string; title: ReactNode; children?: ReactNode }) {
  return <article className="relative break-words rounded-lg border border-border/70 bg-card/80 p-3">
    <span className="absolute -left-4 top-2.5 size-2.5 rounded-full border border-primary/45 bg-card" aria-hidden="true" />
    <p className="text-[11px] font-semibold text-primary">{date}</p>
    <p className="mt-1 text-xs font-semibold text-foreground">{title}</p>
    {children && <div className="mt-1 text-xs leading-5 text-secondary-text">{children}</div>}
  </article>;
}
