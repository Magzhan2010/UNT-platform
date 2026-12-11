import { LOCALE, type Lang } from "./i18n";
import { subjectName } from "./subjects";
import type { ResultRow } from "./types";

export const TYPE_LABELS: Record<string, string> = {
  single: "Бір жауапты (1–25)",
  context: "Мәтінмен жұмыс (26–30)",
  multi: "Бірнеше жауапты (31–35)",
  match: "Сәйкестендіру (36–40)",
};

export function fmtDate(d: Date, withTime = false, lang: Lang = "kk"): string {
  return d.toLocaleString(LOCALE[lang], {
    timeZone: "Asia/Qyzylorda", day: "numeric", month: "short",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function fmtDuration(sec: number, lang: Lang = "kk"): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const [hh, mm] = lang === "ru" ? ["ч", "мин"] : ["сағ", "мин"];
  return h ? `${h} ${hh} ${m} ${mm}` : `${m} ${mm}`;
}

export function studentStats(results: ResultRow[]) {
  const sorted = results.slice().sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
  const bySubject = new Map<string, { got: number; max: number; n: number; trend: number[] }>();
  const byType = new Map<string, { got: number; max: number }>();
  for (const r of sorted) {
    for (const s of r.sections) {
      const cur = bySubject.get(s.subject) ?? { got: 0, max: 0, n: 0, trend: [] };
      cur.got += s.score; cur.max += s.max; cur.n++;
      cur.trend.push(s.max ? Math.round((s.score / s.max) * 100) : 0);
      bySubject.set(s.subject, cur);
      for (const [k, t] of Object.entries(s.byType)) {
        const c = byType.get(k) ?? { got: 0, max: 0 };
        c.got += t.got; c.max += t.max;
        byType.set(k, c);
      }
    }
  }
  const ent = sorted.filter((r) => r.testId.startsWith("ent-"));
  const best = sorted.reduce<ResultRow | null>((b, r) => (!b || r.percent > b.percent ? r : b), null);
  const avg = sorted.length ? Math.round(sorted.reduce((a, r) => a + r.percent, 0) / sorted.length) : 0;
  const last3 = sorted.slice(-3);
  const prev3 = sorted.slice(-6, -3);
  const mean = (xs: ResultRow[]) => (xs.length ? xs.reduce((a, r) => a + r.percent, 0) / xs.length : 0);
  const delta = prev3.length ? Math.round(mean(last3) - mean(prev3)) : null;

  const subjects = Array.from(bySubject.entries())
    .map(([id, v]) => ({ id, name: subjectName(id), ...v, pct: v.max ? Math.round((v.got / v.max) * 100) : 0 }))
    .sort((a, b) => b.pct - a.pct);
  return { sorted, ent, best, avg, delta, subjects, byType, total: sorted.length };
}
