"use client";
import { useT } from "@/components/Lang";
import { motion } from "framer-motion";
import { useId, useState } from "react";

const EASE = [0.22, 1, 0.36, 1] as const;

export function ScoreRing({ value, max, size = 140, label }: { value: number; max: number; size?: number; label?: string }) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#DEE8FD" strokeWidth={10} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2F62D9" strokeWidth={10} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 1.1, ease: EASE }} />
      </svg>
      <div className="absolute text-center">
        <p className="text-3xl font-bold tabular-nums tracking-tight text-navy">{value}</p>
        <p className="text-xs text-ink-faint">{label ?? `/ ${max}`}</p>
      </div>
    </div>
  );
}

export interface LinePoint { label: string; value: number; hint?: string }

export function LineChart({ points, max = 100, height = 220, suffix = "%" }: { points: LinePoint[]; max?: number; height?: number; suffix?: string }) {
  const tt = useT();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = height;
  const pad = { l: 36, r: 16, t: 16, b: 28 };
  if (points.length === 0) return null;
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const area = `${d} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * max));
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={tt("Нәтижелер динамикасы")}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#2F62D9" stopOpacity=".18" />
            <stop offset="100%" stopColor="#2F62D9" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#EEF2FA" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-ink-faint text-[11px] tabular-nums">{t}</text>
          </g>
        ))}
        <motion.path d={area} fill={`url(#g${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />
        <motion.path d={d} fill="none" stroke="#2F62D9" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: EASE }} />
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={x(i) - 16} y={pad.t} width={32} height={H - pad.t - pad.b} fill="transparent" />
            <motion.circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4} fill="#fff" stroke="#2F62D9" strokeWidth={2.5}
              initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.6 + i * 0.05 }} />
            {(points.length <= 12 || i % Math.ceil(points.length / 8) === 0) && (
              <text x={x(i)} y={H - 8} textAnchor="middle" className="fill-ink-faint text-[11px]">{p.label}</text>
            )}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg bg-navy px-2.5 py-1.5 text-xs text-white shadow-lift"
          style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(points[hover].value) / H) * 100}%`, marginTop: -10 }}>
          <span className="font-semibold tabular-nums">{points[hover].value}{suffix}</span>
          {points[hover].hint && <span className="ml-1.5 text-brand-200">{points[hover].hint}</span>}
        </div>
      )}
    </div>
  );
}

export function BarList({ rows }: { rows: { label: string; value: number; max: number; sub?: string }[] }) {
  return (
    <ul className="space-y-3.5">
      {rows.map((r, i) => {
        const pct = r.max ? Math.round((r.value / r.max) * 100) : 0;
        return (
          <li key={r.label}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{r.label}</span>
              <span className="tabular-nums text-ink-soft">{r.sub ?? `${pct}%`}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-brand-50">
              <motion.div className={`h-full rounded-full ${pct >= 70 ? "bg-brand" : pct >= 45 ? "bg-brand-400" : "bg-brand-300"}`}
                initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, delay: i * 0.06, ease: EASE }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function FadeIn({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}
