import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, EyeOff, MinusCircle, ShieldAlert, XCircle } from "lucide-react";
import { BarList, FadeIn, ScoreRing } from "@/components/charts";
import { RichText } from "@/components/RichText";
import { PageHeader, Pct } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getContexts, getEvents, getQuestions, getResults, getTest } from "@/lib/db";
import { answersVisible, sectionQuestions, VIOLATION_TYPES } from "@/lib/exam";
import { parseMatch } from "@/lib/scoring";
import { fmtDate, fmtDuration, TYPE_LABELS } from "@/lib/stats";
import { subjectName } from "@/lib/subjects";
import type { AnswerValue, Question } from "@/lib/types";

export const metadata: Metadata = { title: "Нәтиже" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  submitted: "Тапсырылды",
  auto_submitted: "Бұзушылықтар үшін автоматты түрде аяқталды",
  timeout: "Уақыт бітті",
  expired_autograded: "Бет жабылды — жауаптар журналдан бағаланды",
};
const EVENT_LABEL: Record<string, string> = {
  tab_hidden: "Беттен шықты", window_blur: "Басқа терезеге ауысты", fullscreen_exit: "Толық экраннан шықты",
  copy: "Көшіру әрекеті", paste: "Қою әрекеті", context_menu: "Оң жақ мәзір", devtools_key: "DevTools пернелері", print_key: "Скриншот/басып шығару",
};

function show(q: Question, v: AnswerValue | null | undefined): string {
  if (v == null) return "—";
  if (q.type === "match" && typeof v === "object" && !Array.isArray(v)) {
    return q.items.map((it, i) => `${i + 1}) ${it.slice(0, 40)} → ${q.options[v[String(i + 1)]] ?? "—"}`).join("\n");
  }
  const ls = Array.isArray(v) ? v : String(v).split(",");
  return ls.map((l) => q.options[l] ?? l).join("; ");
}
function correctText(q: Question): string {
  if (q.type === "match") {
    const m = parseMatch(q.answer);
    return q.items.map((it, i) => `${i + 1}) ${it.slice(0, 40)} → ${q.options[m[String(i + 1)]] ?? "?"}`).join("\n");
  }
  return q.answer.split(",").map((l) => q.options[l] ?? l).join("; ");
}

export default async function ResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const id = decodeURIComponent(attemptId);
  const s = await requireSession();
  const r = (await getResults(true)).find((x) => x.attemptId === id);
  if (!r || (r.studentId !== s.sid && s.role !== "teacher")) notFound();
  const [test, all, contexts] = await Promise.all([getTest(r.testId), getQuestions(), getContexts()]);
  const visible = s.role === "teacher" || answersVisible(test);
  const events = s.role === "teacher" ? (await getEvents(id)).filter((e) => VIOLATION_TYPES.has(e.type)) : [];

  const byType = new Map<string, { got: number; max: number }>();
  r.sections.forEach((sec) => Object.entries(sec.byType).forEach(([k, t]) => {
    const c = byType.get(k) ?? { got: 0, max: 0 };
    byType.set(k, { got: c.got + t.got, max: c.max + t.max });
  }));

  return (
    <>
      <Link href={s.role === "teacher" ? "/teacher" : "/dashboard"} className="btn-ghost -ml-3 mb-2 h-8 px-3 text-xs"><ArrowLeft className="size-3.5" /> Артқа</Link>
      <PageHeader eyebrow={`${r.studentName} · ${r.className}`} title={r.testTitle} desc={`${fmtDate(r.submittedAt, true)} · ${STATUS[r.status] ?? r.status}`} />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <FadeIn className="card flex flex-col items-center p-6 text-center">
          <ScoreRing value={r.score} max={r.maxScore} size={170} />
          <div className="mt-3"><Pct value={r.percent} /></div>
          <div className="mt-6 grid w-full grid-cols-2 gap-3 text-left text-sm">
            <div className="rounded-xl bg-canvas p-3"><p className="flex items-center gap-1.5 text-xs text-ink-faint"><Clock className="size-3.5" /> Уақыт</p><p className="mt-1 font-semibold">{fmtDuration(r.durationSec)}</p></div>
            <div className={`rounded-xl p-3 ${r.violations ? "bg-red-50" : "bg-canvas"}`}><p className="flex items-center gap-1.5 text-xs text-ink-faint"><ShieldAlert className="size-3.5" /> Бұзушылық</p><p className={`mt-1 font-semibold ${r.violations ? "text-red-700" : ""}`}>{r.violations}</p></div>
          </div>
        </FadeIn>
        <div className="grid gap-6">
          <FadeIn className="card p-6" delay={0.05}>
            <h2 className="font-semibold text-navy">Пәндер бойынша</h2>
            <div className="mt-5"><BarList rows={r.sections.map((x) => ({ label: `${subjectName(x.subject)} · ${x.variant}-нұсқа`, value: x.score, max: x.max, sub: `${x.score}/${x.max}` }))} /></div>
          </FadeIn>
          <FadeIn className="card p-6" delay={0.1}>
            <h2 className="font-semibold text-navy">Тапсырма түрлері бойынша</h2>
            <div className="mt-5"><BarList rows={Array.from(byType.entries()).map(([k, v]) => ({ label: TYPE_LABELS[k] ?? k, value: v.got, max: v.max, sub: `${v.got}/${v.max}` }))} /></div>
          </FadeIn>
        </div>
      </div>

      {events.length > 0 && (
        <FadeIn className="card mt-6 p-6" delay={0.12}>
          <h2 className="flex items-center gap-2 font-semibold text-red-700"><ShieldAlert className="size-4" /> Бұзушылықтар журналы</h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {events.map((e, i) => <li key={i} className="flex justify-between gap-4"><span>{EVENT_LABEL[e.type] ?? e.type}</span><span className="tabular-nums text-ink-faint">{fmtDate(new Date(e.ts), true)}</span></li>)}
          </ul>
        </FadeIn>
      )}

      <h2 className="mb-4 mt-10 text-lg font-bold text-navy">Сұрақтар талдауы</h2>
      {!visible && (
        <div className="card flex items-center gap-3 p-5 text-sm text-ink-soft"><EyeOff className="size-5 text-brand" /> Дұрыс жауаптар тест жабылғаннан кейін ашылады. Әзірге пәндер мен тапсырма түрлері бойынша нәтиже көрсетілген.</div>
      )}
      {visible && r.sections.map((sec) => {
        const qs = sectionQuestions(all, sec.subject, sec.variant);
        return (
          <section key={sec.subject} className="mb-8">
            <p className="eyebrow mb-3">{subjectName(sec.subject)} · {sec.score}/{sec.max}</p>
            <div className="mb-4 flex flex-wrap gap-1.5">
              {qs.map((q) => {
                const a = r.answers[q.id];
                const tone = !a || a.a == null ? "bg-canvas text-ink-faint" : a.p === a.m ? "bg-emerald-500 text-white" : a.p > 0 ? "bg-amber-400 text-white" : "bg-red-500 text-white";
                return <a key={q.id} href={`#${q.id}`} className={`grid size-9 place-items-center rounded-lg text-xs font-semibold tabular-nums ${tone}`}>{q.num}</a>;
              })}
            </div>
            <div className="space-y-3">
              {qs.map((q) => {
                const a = r.answers[q.id];
                const Icon = !a || a.a == null ? MinusCircle : a.p === a.m ? CheckCircle2 : XCircle;
                const tone = !a || a.a == null ? "text-ink-faint" : a.p === a.m ? "text-emerald-600" : a.p > 0 ? "text-amber-500" : "text-red-600";
                const ctx = q.contextId ? contexts.get(q.contextId) : undefined;
                return (
                  <details key={q.id} id={q.id} className="card group scroll-mt-20 p-4 open:shadow-lift">
                    <summary className="flex cursor-pointer list-none items-start gap-3">
                      <Icon className={`mt-0.5 size-5 shrink-0 ${tone}`} />
                      <span className="min-w-0 flex-1 text-sm"><b className="mr-1.5 text-navy">{q.num}.</b>{q.text.split("\n")[0] || "Суреттегі тапсырма"}</span>
                      <span className="shrink-0 text-xs tabular-nums text-ink-faint">{a?.p ?? 0}/{a?.m ?? 1}</span>
                    </summary>
                    <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
                      {ctx && <p className="text-xs text-ink-faint">Мәтін: «{ctx.title}»</p>}
                      {q.text.trim() && <RichText text={q.text} code={q.subject === "informatics"} className="space-y-2" />}
                      {q.image && <img src={q.image} alt="" className="w-full max-w-2xl rounded-xl border border-line bg-white" />}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-xl bg-canvas p-3"><p className="text-xs text-ink-faint">Сіздің жауабыңыз</p><p className="mt-1 whitespace-pre-line font-medium">{show(q, a?.a)}</p></div>
                        <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Дұрыс жауап</p><p className="mt-1 whitespace-pre-line font-medium text-emerald-900">{correctText(q)}</p></div>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
