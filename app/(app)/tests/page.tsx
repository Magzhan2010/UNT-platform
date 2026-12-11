import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2, Clock, FlaskConical, Layers, Lock } from "lucide-react";
import { PageHeader, Pct } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getAttemptsOf, getDirection, getResultsOf, getTests } from "@/lib/db";
import { pairOf, testMatchesPair } from "@/lib/directions";
import { availability } from "@/lib/exam";
import { fmtDate } from "@/lib/stats";
import { SUBJECTS, subjectName } from "@/lib/subjects";

export const metadata: Metadata = { title: "Тесттер" };
export const dynamic = "force-dynamic";

export default async function TestsPage({ searchParams }: { searchParams: Promise<{ kind?: string; subject?: string }> }) {
  const sp = await searchParams;
  const s = await requireSession();
  const [tests, results, attempts, direction] = await Promise.all([getTests(), getResultsOf(s.sid), getAttemptsOf(s.sid), getDirection(s.sid)]);
  const kind = sp.kind === "practice" ? "practice" : "ent";
  const mine = results.filter((r) => r.studentId === s.sid);
  const best = (id: string) => mine.filter((r) => r.testId === id).reduce<number | null>((b, r) => (b == null || r.percent > b ? r.percent : b), null);

  const visible = tests.filter((t) => t.kind === kind && (t.active || s.role === "teacher"));
  const practiceSubjects = Array.from(new Set(tests.filter((t) => t.kind === "practice").flatMap((t) => t.sections.map((x) => x.subject))));
  const subject = sp.subject && practiceSubjects.includes(sp.subject) ? sp.subject : practiceSubjects[0];
  const mineFirst = (a: typeof visible[number], b: typeof visible[number]) =>
    Number(testMatchesPair(b.sections, direction?.pair)) - Number(testMatchesPair(a.sections, direction?.pair));
  const list = kind === "practice" ? visible.filter((t) => t.sections[0]?.subject === subject) : visible.slice().sort(mineFirst);
  const myPair = pairOf(direction?.pair);
  const avail = await Promise.all(list.map((t) => availability(t, s, { results, attempts })));

  return (
    <>
      <PageHeader eyebrow="Тесттер" title={kind === "ent" ? "Пробный ҰБТ" : "Пән бойынша жаттығу"}
        desc={kind === "ent" ? "Қазақстан тарихы + екі бейіндік пән. Бір таймер, пәндер арасында еркін ауысу — нақты ҰБТ сияқты." : "Бір пәннің бір нұсқасы. Нәтиже мен талдау бірден көрсетіледі."} />

      <div className="mb-6 inline-flex rounded-xl border border-line bg-white p-1" role="tablist">
        {[["ent", "Пробный ҰБТ", Layers], ["practice", "Жаттығу", FlaskConical]].map(([k, label, Icon]) => {
          const I = Icon as typeof Layers;
          return (
            <Link key={k as string} href={`/tests?kind=${k}`} role="tab" aria-selected={kind === k}
              className={`flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium transition ${kind === k ? "bg-navy text-white" : "text-ink-soft hover:text-ink"}`}>
              <I className="size-4" /> {label as string}
            </Link>
          );
        })}
      </div>

      {kind === "ent" && (
        <p className="-mt-2 mb-6 text-sm text-ink-soft">
          {myPair ? <>Сіздің пәндеріңіз: <b className="text-navy">{myPair.label}</b> — бұл тесттер жоғарыда.</> : <>Бейіндік пәндеріңізді <a href="/profile#direction" className="font-medium text-brand hover:underline">профильде</a> таңдаңыз — сәйкес тесттер жоғарыда шығады.</>}
        </p>
      )}

      {kind === "practice" && (
        <div className="mb-6 flex flex-wrap gap-2">
          {practiceSubjects.map((id) => (
            <Link key={id} href={`/tests?kind=practice&subject=${id}`}
              className={`chip h-8 border px-3.5 text-[13px] transition ${id === subject ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft hover:border-brand-200"}`}>
              {subjectName(id)}
            </Link>
          ))}
        </div>
      )}

      <div className={`grid gap-4 ${kind === "ent" ? "md:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}>
        {list.map((t, i) => {
          const av = avail[i];
          const b = best(t.id);
          const done = av.attemptsUsed > 0;
          const resume = av.ok && av.resume;
          return (
            <div key={t.id} className="card group flex flex-col p-5 transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lift animate-fade-up"
              style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold leading-snug text-navy">
                  {kind === "practice" ? `${t.sections[0].variant}-нұсқа` : t.title}
                  {kind === "ent" && testMatchesPair(t.sections, direction?.pair) && <span className="chip ml-2 bg-navy align-middle text-white">Менің бағытым</span>}
                </p>
                {done && b != null ? <Pct value={b} /> : done ? <CheckCircle2 className="size-5 text-emerald-600" /> : null}
              </div>
              {kind === "ent" && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {t.sections.map((x) => (
                    <span key={x.subject} className="chip bg-brand-50 text-brand-700">{SUBJECTS[x.subject]?.name ?? x.subject}</span>
                  ))}
                </div>
              )}
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint">
                <Clock className="size-3.5" /> {t.durationMin} мин · {av.attemptsUsed}/{t.attemptsAllowed} әрекет
                {t.closeAt && <> · {fmtDate(t.closeAt, true)} дейін</>}
              </p>
              <div className="mt-auto pt-4">
                {av.ok ? (
                  <Link href={`/exam/${t.id}`} className={`${resume ? "btn-navy" : "btn-primary"} h-9 w-full`}>
                    {resume ? "Жалғастыру" : done ? "Қайта тапсыру" : "Бастау"}
                  </Link>
                ) : (
                  <p className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-canvas text-xs text-ink-faint"><Lock className="size-3.5" /> {av.reason}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
