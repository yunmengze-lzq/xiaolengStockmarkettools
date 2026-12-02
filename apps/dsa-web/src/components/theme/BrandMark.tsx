import { cn } from '../../utils/cn';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('brand-mark inline-flex shrink-0 overflow-hidden border border-primary/30', className)} aria-hidden="true">
      <img src="/xiaoleng-icon.png" alt="" className="size-full object-cover" />
    </span>
  );
}
