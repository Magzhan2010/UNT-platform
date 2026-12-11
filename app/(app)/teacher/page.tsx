import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ClipboardList, ShieldAlert, TrendingUp, Users } from "lucide-react";
import { BarList, FadeIn } from "@/components/charts";
import { EmptyState, PageHeader, Pct, StatCard } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getQuestions, getResults, getStudents, storageMode } from "@/lib/db";
import { finalizeExpired, sectionQuestions } from "@/lib/exam";
import { fmtDate } from "@/lib/stats";
import { subjectName } from "@/lib/subjects";

export const metadata: Metadata = { title: "Сынып шолуы" };
export const dynamic = "force-dynamic";

export default async function TeacherPage({ searchParams }: { searchParams: Promise<{ cls?: string; test?: string }> }) {
  await requireSession("teacher");
  const sp = await searchParams;
  await finalizeExpired();
  const [results, students, questions] = await Promise.all([getResults(true), getStudents(), getQuestions()]);
  const pupils = students.filter((s) => s.role === "student");
  const classes = Array.from(new Set(pupils.map((p) => p.className).filter(Boolean))).sort();
  const cls = sp.cls && classes.includes(sp.cls) ? sp.cls : "";
  const inClass = (id: string) => !cls || pupils.find((p) => p.id === id)?.className === cls;
  const rs = results.filter((r) => inClass(r.studentId));
  const testIds = Array.from(new Set(rs.map((r) => r.testId)));
  const testId = sp.test && testIds.includes(sp.test) ? sp.test : testIds[0];
  const tr = rs.filter((r) => r.testId === testId);

  const avg = rs.length ? Math.round(rs.reduce((a, r) => a + r.percent, 0) / rs.length) : 0;
  const totalViol = rs.reduce((a, r) => a + r.violations, 0);

  const table = pupils.filter((p) => !cls || p.className === cls).map((p) => {
    const mine = rs.filter((r) => r.studentId === p.id).sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
    return {
      p, n: mine.length,
      avg: mine.length ? mine.reduce((a, r) => a + r.percent, 0) / mine.length : null,
      last: mine.at(-1),
      viol: mine.reduce((a, r) => a + r.violations, 0),
    };
  }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));

  // question difficulty for the selected test
  const difficulty: { label: string; value: number; max: number; sub: string }[] = [];
  if (tr.length) {
    for (const sec of tr[0].sections) {
      for (const q of sectionQuestions(questions, sec.subject, sec.variant)) {
        const full = tr.filter((r) => { const a = r.answers[q.id]; return a && a.p === a.m; }).length;
        difficulty.push({ label: `${subjectName(q.subject)} · ${q.num}. ${(q.text.split("\n")[0] || "суреттегі тапсырма").slice(0, 70)}`, value: full, max: tr.length, sub: `${Math.round((full / tr.length) * 100)}% толық дұрыс` });
      }
    }
    difficulty.sort((a, b) => a.value / a.max - b.value / b.max);
  }
  const buckets = [0, 20, 40, 60, 80].map((lo) => ({ lo, n: tr.filter((r) => r.percent >= lo && (lo === 80 ? r.percent <= 100 : r.percent < lo + 20)).length }));
  const maxB = Math.max(1, ...buckets.map((b) => b.n));

  return (
    <>
      <PageHeader eyebrow="Мұғалім" title="Сынып шолуы"
        desc={storageMode() === "google-sheets" ? "Нәтижелер Google Sheets-тегі Results, Events кестелеріне автоматты түрде жазылады." : "Локалды режим: Google Sheets әлі қосылмаған (README қараңыз)."}
        action={
          <form className="flex gap-2">
            <select name="cls" defaultValue={cls} className="input h-10 w-auto" aria-label="Сынып">
              <option value="">Барлық сыныптар</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button className="btn-outline">Сүзу</button>
          </form>
        } />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} label="Оқушылар" value={table.length} />
        <StatCard icon={ClipboardList} label="Тапсырылған тест" value={rs.length} delay={60} />
        <StatCard icon={TrendingUp} label="Орташа нәтиже" value={`${avg}%`} delay={120} />
        <StatCard icon={ShieldAlert} label="Бұзушылықтар" value={totalViol} hint="барлық тесттерде" delay={180} />
      </div>

      <FadeIn className="card mt-6 overflow-hidden" delay={0.1}>
        <h2 className="px-6 pt-6 font-semibold text-navy">Оқушылар рейтингі</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-faint">
              <tr><th className="px-6 py-2 font-medium">#</th><th className="px-3 py-2 font-medium">Оқушы</th><th className="px-3 py-2 font-medium">Сынып</th><th className="px-3 py-2 font-medium">Тест</th><th className="px-3 py-2 font-medium">Орташа</th><th className="px-3 py-2 font-medium">Соңғы</th><th className="px-3 py-2 font-medium">Бұзушылық</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {table.map((row, i) => (
                <tr key={row.p.id} className="hover:bg-canvas">
                  <td className="px-6 py-3 tabular-nums text-ink-faint">{i + 1}</td>
                  <td className="px-3 py-3 font-medium">{row.p.fullName}</td>
                  <td className="px-3 py-3 text-ink-soft">{row.p.className}</td>
                  <td className="px-3 py-3 tabular-nums">{row.n}</td>
                  <td className="px-3 py-3">{row.avg == null ? <span className="text-ink-faint">—</span> : <Pct value={row.avg} />}</td>
                  <td className="px-3 py-3">{row.last ? <Link className="text-brand hover:underline" href={`/results/${encodeURIComponent(row.last.attemptId)}`}>{row.last.score}/{row.last.maxScore} · {fmtDate(row.last.submittedAt)}</Link> : <span className="text-ink-faint">—</span>}</td>
                  <td className="px-3 py-3">{row.viol ? <span className="chip bg-red-50 text-red-700"><AlertTriangle className="size-3" />{row.viol}</span> : <span className="text-ink-faint">0</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FadeIn>

      <div className="mb-4 mt-10 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-bold text-navy">Тест талдауы</h2>
        {testIds.length > 0 && (
          <form className="flex gap-2">
            {cls && <input type="hidden" name="cls" value={cls} />}
            <select name="test" defaultValue={testId} className="input h-10 w-auto max-w-[360px]" aria-label="Тест">
              {testIds.map((t) => <option key={t} value={t}>{rs.find((r) => r.testId === t)?.testTitle ?? t}</option>)}
            </select>
            <button className="btn-outline">Көрсету</button>
          </form>
        )}
      </div>

      {tr.length === 0 ? (
        <div className="card"><EmptyState icon={ClipboardList} title="Нәтиже әлі жоқ" desc="Оқушылар тест тапсырғаннан кейін мұнда әр сұрақтың қиындығы мен балл таралуы көрсетіледі." /></div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <FadeIn className="card p-6">
            <h3 className="font-semibold text-navy">Балл таралуы</h3>
            <p className="text-xs text-ink-faint">{tr.length} нәтиже · орташа {Math.round(tr.reduce((a, r) => a + r.percent, 0) / tr.length)}%</p>
            <div className="mt-6 flex h-40 items-end gap-2">
              {buckets.map((b) => (
                <div key={b.lo} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-xs tabular-nums text-ink-soft">{b.n}</span>
                  <div className="w-full rounded-t-lg bg-brand transition-all" style={{ height: `${(b.n / maxB) * 100}%`, minHeight: 4, opacity: 0.45 + b.lo / 160 }} />
                  <span className="text-[10px] text-ink-faint">{b.lo}–{b.lo + 20}%</span>
                </div>
              ))}
            </div>
            <ul className="mt-6 divide-y divide-line text-sm">
              {tr.slice().sort((a, b) => b.percent - a.percent).map((r) => (
                <li key={r.attemptId} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/results/${encodeURIComponent(r.attemptId)}`} className="truncate hover:text-brand">{r.studentName}</Link>
                  <span className="flex shrink-0 items-center gap-2">{r.violations > 0 && <ShieldAlert className="size-3.5 text-red-600" />}<span className="tabular-nums text-ink-soft">{r.score}/{r.maxScore}</span></span>
                </li>
              ))}
            </ul>
          </FadeIn>
          <FadeIn className="card p-6" delay={0.05}>
            <h3 className="font-semibold text-navy">Ең қиын сұрақтар</h3>
            <p className="mb-5 text-xs text-ink-faint">Толық балл алған оқушылар үлесі бойынша — ең төменгісі жоғарыда</p>
            <BarList rows={difficulty.slice(0, 12)} />
          </FadeIn>
        </div>
      )}
    </>
  );
}
