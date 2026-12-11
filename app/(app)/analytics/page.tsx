import type { Metadata } from "next";
import { BarChart3, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import { BarList, FadeIn, LineChart } from "@/components/charts";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getResults, getStudent } from "@/lib/db";
import { fmtDate, studentStats, TYPE_LABELS } from "@/lib/stats";

export const metadata: Metadata = { title: "Аналитика" };
export const dynamic = "force-dynamic";

export default async function Analytics() {
  const s = await requireSession();
  const [results, student] = await Promise.all([getResults(true), getStudent(s.sid)]);
  const st = studentStats(results.filter((r) => r.studentId === s.sid));

  if (st.total === 0) {
    return (
      <>
        <PageHeader eyebrow="Аналитика" title="Сіздің прогресіңіз" />
        <div className="card"><EmptyState icon={BarChart3} title="Деректер әлі жоқ" desc="Бірнеше тест тапсырған соң мұнда пәндер, тапсырма түрлері және уақыт бойынша талдау пайда болады." href="/tests" cta="Тест тапсыру" /></div>
      </>
    );
  }

  const types = Array.from(st.byType.entries()).map(([k, v]) => ({ k, ...v, pct: v.max ? v.got / v.max : 0 }));
  const weakType = types.slice().sort((a, b) => a.pct - b.pct)[0];
  const weakSubject = st.subjects.at(-1);
  const strongSubject = st.subjects[0];
  const entPoints = st.ent.map((r) => ({ label: fmtDate(r.submittedAt), value: r.score, hint: `${r.maxScore} балдан` }));
  const target = student?.targetScore ?? null;

  return (
    <>
      <PageHeader eyebrow="Аналитика" title="Сіздің прогресіңіз" desc="Барлық тапсырылған тесттер негізінде есептелген." />

      <div className="grid gap-4 md:grid-cols-3">
        {strongSubject && (
          <FadeIn className="card p-5">
            <p className="flex items-center gap-2 text-sm text-ink-soft"><TrendingUp className="size-4 text-emerald-600" /> Күшті пән</p>
            <p className="mt-2 text-lg font-bold text-navy">{strongSubject.name}</p>
            <p className="text-sm text-ink-faint">{strongSubject.pct}% орташа</p>
          </FadeIn>
        )}
        {weakSubject && st.subjects.length > 1 && (
          <FadeIn className="card p-5" delay={0.05}>
            <p className="flex items-center gap-2 text-sm text-ink-soft"><TrendingDown className="size-4 text-red-600" /> Назар аудару керек</p>
            <p className="mt-2 text-lg font-bold text-navy">{weakSubject.name}</p>
            <p className="text-sm text-ink-faint">{weakSubject.pct}% орташа</p>
          </FadeIn>
        )}
        {weakType && (
          <FadeIn className="card p-5" delay={0.1}>
            <p className="flex items-center gap-2 text-sm text-ink-soft"><Lightbulb className="size-4 text-amber-500" /> Әлсіз тапсырма түрі</p>
            <p className="mt-2 text-lg font-bold text-navy">{TYPE_LABELS[weakType.k] ?? weakType.k}</p>
            <p className="text-sm text-ink-faint">{Math.round(weakType.pct * 100)}% балл жиналды</p>
          </FadeIn>
        )}
      </div>

      <FadeIn className="card mt-6 p-6" delay={0.1}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-navy">Пробный ҰБТ балдары</h2>
          {target && <p className="text-sm text-ink-soft">Мақсат: <b className="text-navy">{target}</b> балл</p>}
        </div>
        {entPoints.length ? (
          <div className="mt-4"><LineChart points={entPoints} max={Math.max(...st.ent.map((r) => r.maxScore), target ?? 0)} suffix=" балл" /></div>
        ) : <p className="mt-4 text-sm text-ink-soft">Толық пробный ҰБТ тапсырған соң балл динамикасы көрсетіледі.</p>}
      </FadeIn>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <FadeIn className="card p-6" delay={0.15}>
          <h2 className="font-semibold text-navy">Пәндер бойынша орташа</h2>
          <div className="mt-5"><BarList rows={st.subjects.map((x) => ({ label: x.name, value: x.got, max: x.max, sub: `${x.pct}% · ${x.n} тест` }))} /></div>
        </FadeIn>
        <FadeIn className="card p-6" delay={0.2}>
          <h2 className="font-semibold text-navy">Тапсырма түрлері</h2>
          <div className="mt-5"><BarList rows={types.map((t) => ({ label: TYPE_LABELS[t.k] ?? t.k, value: t.got, max: t.max, sub: `${t.got}/${t.max}` }))} /></div>
        </FadeIn>
      </div>

      <FadeIn className="card mt-6 p-6" delay={0.25}>
        <h2 className="font-semibold text-navy">Барлық тесттер (%)</h2>
        <div className="mt-4"><LineChart points={st.sorted.map((r) => ({ label: fmtDate(r.submittedAt), value: Math.round(r.percent), hint: r.testTitle.slice(0, 30) }))} /></div>
      </FadeIn>
    </>
  );
}
