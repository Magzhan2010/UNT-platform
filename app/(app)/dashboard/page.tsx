import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Award, ClipboardList, Clock, Target, TrendingUp } from "lucide-react";
import { BarList, FadeIn, LineChart, ScoreRing } from "@/components/charts";
import { EmptyState, PageHeader, Pct, StatCard } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getAttemptsOf, getDirection, getResultsOf, getStudent, getTests } from "@/lib/db";
import { pairOf, testMatchesPair } from "@/lib/directions";
import { availability, finalizeExpired } from "@/lib/exam";
import { fmtDate, studentStats } from "@/lib/stats";
import { subjectName } from "@/lib/subjects";
import { getExamLang, getLang, getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Басты бет" };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const tt = await getT();
  const lang = await getLang();
  const s = await requireSession();
  await finalizeExpired(s.sid);
  const [results, tests, student, attempts, direction] = await Promise.all([getResultsOf(s.sid), getTests(), getStudent(s.sid), getAttemptsOf(s.sid), getDirection(s.sid)]);
  const mine = results;
  const st = studentStats(mine);

  // Assigned ENT trial tests that are currently open for this student
  const examLang = await getExamLang();
  const entTests = tests.filter((t) => t.kind === "ent" && t.active && t.lang === examLang && (!direction?.pair || testMatchesPair(t.sections, direction.pair)));
  const upcoming: { id: string; title: string; mins: number; closeAt: Date | null }[] = [];
  for (const t of entTests) {
    if (upcoming.length >= 3) break;
    const av = await availability(t, s, { results, attempts });
    if (av.ok) upcoming.push({ id: t.id, title: tt(t.title), mins: t.durationMin, closeAt: t.closeAt });
  }

  const lastEnt = st.ent.at(-1);
  const target = direction?.targetScore ?? student?.targetScore ?? null;
  const pair = pairOf(direction?.pair);
  const firstName = s.name.split(" ")[0];

  return (
    <>
      <PageHeader eyebrow={fmtDate(new Date(), false, lang)} title={tt("Сәлем, {firstName}!", { firstName })}
        desc={tt("Мұнда сіздің пробный ҰБТ нәтижелеріңіз бен келесі қадамдарыңыз.")}
        action={<Link href="/tests" className="btn-primary">{tt("Тест тапсыру ")}<ArrowRight className="size-4" /></Link>} />

      {!direction && s.role === "student" && (
        <Link href="/profile#direction" className="card mb-6 flex items-center justify-between gap-4 border-brand-200 bg-brand-50/60 p-5 transition hover:shadow-lift animate-fade-up">
          <div>
            <p className="font-semibold text-navy">{tt("Бағытыңызды таңдаңыз")}</p>
            <p className="mt-0.5 text-sm text-ink-soft">{tt("Бейіндік пәндер, мамандық, университет және мақсат балы — платформа тесттер мен аналитиканы соған бейімдейді.")}</p>
          </div>
          <ArrowRight className="size-5 shrink-0 text-brand" />
        </Link>
      )}
      {pair && <p className="mb-4 text-sm text-ink-soft">{tt("Бағыт: ")}<b className="text-navy">{tt(direction?.field ?? "")}</b>{direction?.specialty ? ` · ${direction.specialty}` : ""} · {tt(pair.label)}</p>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={ClipboardList} label={tt("Тапсырылған тест")} value={st.total} hint={tt("барлық әрекеттер")} />
        <StatCard icon={TrendingUp} label={tt("Орташа нәтиже")} value={`${st.avg}%`} delay={60}
          hint={st.delta == null ? tt("соңғы 3 тестен кейін") : tt("{delta0}{delta}% соңғы 3 тест", { delta0: st.delta >= 0 ? "+" : "", delta: st.delta })} />
        <StatCard icon={Award} label={tt("Үздік нәтиже")} value={st.best ? `${st.best.percent}%` : "—"} hint={tt(st.best?.testTitle)} delay={120} />
        <StatCard icon={Target} label={tt("Мақсат")} value={target ? tt("{target} балл", { target }) : "—"} hint={target ? tt("пробный ҰБТ балы бойынша") : tt("профильде көрсетілмеген")} delay={180} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <FadeIn className="card p-6" delay={0.1}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">{tt("Нәтижелер динамикасы")}</h2>
            <Link href="/analytics" className="btn-ghost h-8 px-2.5 text-xs">{tt("Толығырақ ")}<ArrowUpRight className="size-3.5" /></Link>
          </div>
          {st.sorted.length ? (
            <div className="mt-4">
              <LineChart points={st.sorted.slice(-12).map((r) => ({ label: fmtDate(r.submittedAt, false, lang), value: Math.round(r.percent), hint: tt(r.testTitle).slice(0, 28) }))} />
            </div>
          ) : (
            <EmptyState icon={TrendingUp} title={tt("Әзірге нәтиже жоқ")} desc={tt("Алғашқы тестті тапсырғаннан кейін мұнда прогресс графигі пайда болады.")} href="/tests" cta={tt("Тест таңдау")} />
          )}
        </FadeIn>

        <FadeIn className="card flex flex-col items-center p-6 text-center" delay={0.15}>
          <h2 className="self-start font-semibold text-navy">{tt("Соңғы пробный ҰБТ")}</h2>
          {lastEnt ? (
            <>
              <div className="mt-5"><ScoreRing value={lastEnt.score} max={lastEnt.maxScore} /></div>
              <p className="mt-4 text-sm font-medium">{tt(lastEnt.testTitle)}</p>
              <p className="text-xs text-ink-faint">{fmtDate(lastEnt.submittedAt, true, lang)}</p>
              <Link href={`/results/${encodeURIComponent(lastEnt.attemptId)}`} className="btn-outline mt-5 w-full">{tt("Талдауды ашу")}</Link>
            </>
          ) : (
            <EmptyState icon={Award} title={tt("Толық ҰБТ әлі тапсырылмаған")} desc={tt("Қазақстан тарихы + 2 бейіндік пән. Нақты ҰБТ форматында.")} href="/tests?kind=ent" cta={tt("Пробный ҰБТ бастау")} />
          )}
        </FadeIn>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <FadeIn className="card p-6" delay={0.2}>
          <h2 className="font-semibold text-navy">{tt("Қолжетімді пробный ҰБТ")}</h2>
          {upcoming.length ? (
            <ul className="mt-4 divide-y divide-line">
              {upcoming.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{tt(t.title)}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-faint"><Clock className="size-3.5" /> {t.mins}{tt(" мин")}{t.closeAt ? tt(" · {fmtDate} дейін", { fmtDate: fmtDate(t.closeAt, true, lang) }) : ""}</p>
                  </div>
                  <Link href={`/exam/${t.id}`} className="btn-primary h-9 shrink-0 px-3.5">{tt("Бастау")}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-soft">{tt("Қазір ашық пробный ҰБТ жоқ. Пән бойынша жаттығу тесттерін тапсыра аласыз.")}</p>
          )}
        </FadeIn>
        <FadeIn className="card p-6" delay={0.25}>
          <h2 className="font-semibold text-navy">{tt("Пәндер бойынша")}</h2>
          <div className="mt-5">
            {st.subjects.length ? (
              <BarList rows={st.subjects.map((x) => ({ label: x.name, value: x.got, max: x.max }))} />
            ) : (
              <p className="text-sm text-ink-soft">{tt("Тест тапсырғаннан кейін әр пән бойынша үлгерім көрсетіледі.")}</p>
            )}
          </div>
        </FadeIn>
      </div>

      {mine.length > 0 && (
        <FadeIn className="card mt-6 overflow-hidden" delay={0.3}>
          <h2 className="px-6 pt-6 font-semibold text-navy">{tt("Соңғы нәтижелер")}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-faint">
                <tr><th className="px-6 py-2 font-medium">{tt("Тест")}</th><th className="px-3 py-2 font-medium">{tt("Күні")}</th><th className="px-3 py-2 font-medium">{tt("Балл")}</th><th className="px-3 py-2 font-medium">%</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {st.sorted.slice(-6).reverse().map((r) => (
                  <tr key={r.attemptId} className="transition-colors hover:bg-canvas">
                    <td className="px-6 py-3 font-medium">{tt(r.testTitle)}<span className="block text-xs font-normal text-ink-faint">{r.sections.map((x) => tt(subjectName(x.subject))).join(" · ")}</span></td>
                    <td className="px-3 py-3 text-ink-soft">{fmtDate(r.submittedAt, true, lang)}</td>
                    <td className="px-3 py-3 tabular-nums">{r.score}/{r.maxScore}</td>
                    <td className="px-3 py-3"><Pct value={r.percent} /></td>
                    <td className="px-6 py-3 text-right"><Link className="text-brand hover:underline" href={`/results/${encodeURIComponent(r.attemptId)}`}>{tt("Ашу")}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </FadeIn>
      )}
    </>
  );
}
