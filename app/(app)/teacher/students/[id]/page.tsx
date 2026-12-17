import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Award, ClipboardList, Compass, ShieldAlert, TrendingUp, XCircle } from "lucide-react";
import { BarList, FadeIn, LineChart } from "@/components/charts";
import { DirectionSummary, IdentityCard, SchoolStats } from "@/components/StudentPanels";
import { PageHeader, Pct, StatCard } from "@/components/ui";
import { correctAnswer, questionTitle, showAnswer } from "@/lib/answer-format";
import { requireSession } from "@/lib/auth";
import { getDirection, getQuestions, getResultsOf, getStudent } from "@/lib/db";
import { pairOf } from "@/lib/directions";
import { dssStudent } from "@/lib/dss";
import { finalizeExpired } from "@/lib/exam";
import { fmtDate, studentStats, TYPE_LABELS } from "@/lib/stats";
import { subjectName } from "@/lib/subjects";
import { getLang, getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Оқушы" };
export const dynamic = "force-dynamic";

export default async function TeacherStudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ subject?: string }> }) {
  const tt = await getT();
  const lang = await getLang();
  await requireSession("teacher");
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = decodeURIComponent(raw);
  const student = await getStudent(id);
  if (!student) notFound();
  await finalizeExpired(id);
  const [dss, results, direction, questions] = await Promise.all([dssStudent(id), getResultsOf(id), getDirection(id), getQuestions()]);
  const st = studentStats(results);
  const byId = new Map(questions.map((q) => [q.id, q]));

  // Every mistake across all attempts (newest first)
  const mistakes = st.sorted.slice().reverse().flatMap((r) =>
    Object.entries(r.answers)
      .filter(([, a]) => a.p < a.m)
      .map(([qid, a]) => ({ q: byId.get(qid), a, r }))
      .filter((m): m is typeof m & { q: NonNullable<typeof m.q> } => Boolean(m.q)),
  );
  const subjects = Array.from(new Set(mistakes.map((m) => m.q.subject)));
  const subjectFilter = sp.subject && subjects.includes(sp.subject) ? sp.subject : "";
  const shown = mistakes.filter((m) => !subjectFilter || m.q.subject === subjectFilter);
  const skipped = mistakes.filter((m) => m.a.a == null).length;
  const violations = results.reduce((a, r) => a + r.violations, 0);
  const pair = pairOf(direction?.pair);

  return (
    <>
      <Link href="/teacher/class" className="btn-ghost -ml-3 mb-2 h-8 px-3 text-xs"><ArrowLeft className="size-3.5" />{tt(" Сынып шолуы")}</Link>
      <PageHeader eyebrow={tt("Оқушы")} title={student.fullName} desc={pair ? `${tt("Бағыт:")} ${tt(pair.label)}${direction?.targetScore ? ` · ${tt("мақсат {target}", { target: direction.targetScore })}` : ""}` : tt("Бағыт әлі таңдалмаған")} />
      <IdentityCard name={student.fullName} cls={student.className} dss={dss} />

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={ClipboardList} label={tt("Тапсырылған тест")} value={st.total} />
        <StatCard icon={TrendingUp} label={tt("Орташа")} value={`${st.avg}%`} hint={st.delta == null ? undefined : tt("{delta0}{delta}% соңғы 3 тест", { delta0: st.delta >= 0 ? "+" : "", delta: st.delta })} delay={60} />
        <StatCard icon={Award} label={tt("Үздік ҰБТ")} value={st.ent.length ? `${Math.max(...st.ent.map((r) => r.score))}` : "—"} hint={direction?.targetScore ? tt("мақсат {targetScore}", { targetScore: direction.targetScore }) : undefined} delay={120} />
        <StatCard icon={ShieldAlert} label={tt("Бұзушылықтар")} value={violations} delay={180} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <FadeIn className="card p-6">
          <h2 className="font-semibold text-navy">{tt("Прогресс")}</h2>
          {st.sorted.length ? <div className="mt-4"><LineChart points={st.sorted.map((r) => ({ label: fmtDate(r.submittedAt, false, lang), value: Math.round(r.percent), hint: tt(r.testTitle).slice(0, 30) }))} /></div>
            : <p className="mt-4 text-sm text-ink-soft">{tt("Әлі тест тапсырмаған.")}</p>}
        </FadeIn>
        <FadeIn className="card p-6" delay={0.05}>
          <h2 className="flex items-center gap-2 font-semibold text-navy"><Compass className="size-4 text-brand" />{tt(" Бағыты")}</h2>
          <div className="mt-4"><DirectionSummary d={direction} /></div>
        </FadeIn>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <FadeIn className="card p-6">
          <h2 className="font-semibold text-navy">{tt("Пәндер бойынша")}</h2>
          <p className="mb-5 text-xs text-ink-faint">{tt("Ең әлсізі төменде")}</p>
          {st.subjects.length ? <BarList rows={st.subjects.map((x) => ({ label: x.name, value: x.got, max: x.max, sub: tt("{pct}% · {n} тест", { pct: x.pct, n: x.n }) }))} /> : <p className="text-sm text-ink-soft">{tt("Деректер жоқ.")}</p>}
        </FadeIn>
        <FadeIn className="card p-6" delay={0.05}>
          <h2 className="font-semibold text-navy">{tt("Тапсырма түрлері")}</h2>
          <p className="mb-5 text-xs text-ink-faint">{tt("Қай форматта жиі қателеседі")}</p>
          {st.byType.size ? <BarList rows={Array.from(st.byType.entries()).map(([k, v]) => ({ label: tt(TYPE_LABELS[k] ?? k), value: v.got, max: v.max, sub: `${v.got}/${v.max}` }))} /> : <p className="text-sm text-ink-soft">{tt("Деректер жоқ.")}</p>}
        </FadeIn>
      </div>

      <div className="mt-6"><SchoolStats dss={dss} /></div>

      <FadeIn className="card mt-6 overflow-hidden">
        <h2 className="px-6 pt-6 font-semibold text-navy">{tt("Тапсырған тесттері")}</h2>
        {results.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-faint"><tr><th className="px-6 py-2 font-medium">{tt("Тест")}</th><th className="px-3 py-2 font-medium">{tt("Күні")}</th><th className="px-3 py-2 font-medium">{tt("Балл")}</th><th className="px-3 py-2 font-medium">%</th><th className="px-3 py-2 font-medium">{tt("Бұзушылық")}</th><th /></tr></thead>
              <tbody className="divide-y divide-line">
                {st.sorted.slice().reverse().map((r) => (
                  <tr key={r.attemptId} className="hover:bg-canvas">
                    <td className="px-6 py-3 font-medium">{tt(r.testTitle)}</td>
                    <td className="px-3 py-3 text-ink-soft">{fmtDate(r.submittedAt, true, lang)}</td>
                    <td className="px-3 py-3 tabular-nums">{r.score}/{r.maxScore}</td>
                    <td className="px-3 py-3"><Pct value={r.percent} /></td>
                    <td className="px-3 py-3">{r.violations ? <span className="chip bg-red-50 text-red-700"><AlertTriangle className="size-3" />{r.violations}</span> : "0"}</td>
                    <td className="px-6 py-3 text-right"><Link className="text-brand hover:underline" href={`/results/${encodeURIComponent(r.attemptId)}`}>{tt("Талдау")}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="px-6 pb-6 pt-3 text-sm text-ink-soft">{tt("Әзірге жоқ.")}</p>}
      </FadeIn>

      <div className="mb-4 mt-10 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-navy">{tt("Қателер")}</h2>
          <p className="text-sm text-ink-soft">{mistakes.length}{tt(" қате жауап, оның ")}{skipped}{tt(" — жауапсыз қалған")}</p>
        </div>
        {subjects.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Link href={`/teacher/students/${encodeURIComponent(id)}`} className={`chip h-8 border px-3 text-[13px] ${!subjectFilter ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft"}`}>{tt("Барлығы")}</Link>
            {subjects.map((sub) => (
              <Link key={sub} href={`/teacher/students/${encodeURIComponent(id)}?subject=${sub}`} className={`chip h-8 border px-3 text-[13px] ${subjectFilter === sub ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft"}`}>
                {tt(subjectName(sub))} · {mistakes.filter((m) => m.q.subject === sub).length}
              </Link>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-3">
        {shown.slice(0, 60).map(({ q, a, r }) => (
          <details key={`${r.attemptId}-${q.id}`} className="card p-4 open:shadow-lift">
            <summary className="flex cursor-pointer list-none items-start gap-3">
              <XCircle className={`mt-0.5 size-5 shrink-0 ${a.a == null ? "text-ink-faint" : a.p > 0 ? "text-amber-500" : "text-red-600"}`} />
              <span className="min-w-0 flex-1 text-sm"><b className="mr-1.5 text-navy">{tt(subjectName(q.subject))} · {q.variant}{tt("-нұсқа · ")}{q.num}.</b>{questionTitle(q)}</span>
              <span className="shrink-0 text-xs text-ink-faint">{fmtDate(r.submittedAt, false, lang)}</span>
            </summary>
            <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
              {q.image && <img src={q.image} alt="" className="w-full max-w-2xl rounded-xl border border-line bg-white" />}
              {q.text && <p className="whitespace-pre-line">{q.text}</p>}
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-red-50 p-3"><p className="text-xs text-red-700">{tt("Оқушы жауабы · ")}{a.p}/{a.m}{tt(" балл")}</p><p className="mt-1 whitespace-pre-line font-medium">{showAnswer(q, a.a)}</p></div>
                <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-emerald-700">{tt("Дұрыс жауап")}</p><p className="mt-1 whitespace-pre-line font-medium text-emerald-900">{correctAnswer(q)}</p></div>
              </div>
            </div>
          </details>
        ))}
        {shown.length === 0 && <p className="card p-6 text-sm text-ink-soft">{tt("Қате жоқ.")}</p>}
        {shown.length > 60 && <p className="text-center text-xs text-ink-faint">{tt("Соңғы 60 қате көрсетілді (барлығы ")}{shown.length}).</p>}
      </div>
    </>
  );
}
