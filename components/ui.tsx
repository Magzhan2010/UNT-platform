import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export function PageHeader({ eyebrow, title, desc, action }: { eyebrow?: string; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-navy sm:text-[28px]">{title}</h1>
        {desc && <p className="mt-1.5 max-w-2xl text-sm text-ink-soft">{desc}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, hint, delay = 0 }: { icon: LucideIcon; label: string; value: React.ReactNode; hint?: React.ReactNode; delay?: number }) {
  return (
    <div className="card p-5 animate-fade-up" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-2 text-ink-soft">
        <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand"><Icon className="size-4" /></span>
        <span className="text-[13px] font-medium">{label}</span>
      </div>
      <p className="mt-3 text-[26px] font-bold tabular-nums tracking-tight text-navy">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, desc, href, cta }: { icon: LucideIcon; title: string; desc: string; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand"><Icon className="size-5" /></span>
      <p className="mt-4 font-semibold text-navy">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-ink-soft">{desc}</p>
      {href && cta && <Link href={href} className="btn-primary mt-5">{cta}</Link>}
    </div>
  );
}

export function Pct({ value }: { value: number }) {
  const tone = value >= 70 ? "bg-emerald-50 text-emerald-700" : value >= 45 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700";
  return <span className={`chip tabular-nums ${tone}`}>{Math.round(value)}%</span>;
}
