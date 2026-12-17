import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, ClipboardCheck, ClipboardList, Compass, FilePlus2, KeyRound, ShieldAlert, TrendingDown, TrendingUp, Trophy, Users, Wand2 } from "lucide-react";
import { FadeIn } from "@/components/charts";
import { PageHeader, Pct, StatCard } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getCustomTests } from "@/lib/content";
import { getAllDirections, getResults, getStudent, getStudents } from "@/lib/db";
import { finalizeExpired } from "@/lib/exam";
import { problemsOf } from "@/lib/qcheck";
import { reviewData, sumBuckets, type Bucket } from "@/lib/review-stats";
import { fmtDate } from "@/lib/stats";
import { SUBJECTS, subjectName } from "@/lib/subjects";
import { getTeacher } from "@/lib/teachers";
import { getLang, getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Мұғалім панелі" };
export const dynamic = "force-dynamic";

const DAY = 86_400_000;

export default async function TeacherHome() {
  const tt = await getT();
  const lang = await getLang();
  const s = await requireSession("teacher");
  await finalizeExpired();
  const [people, results, directions, review, custom, me, acc] = await Promise.all([
    getStudents(), getResults(), getAllDirections(), reviewData(), getCustomTests(), getStudent(s.sid), getTeacher(s.sid),
  ]);
  const pupils = people.filter((p) => p.role === "student");
  const pupilIds = new Set(pupils.map((p) => p.id));
  const rs = results.filter((r) => pupilIds.has(r.studentId)).sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
  const now = Date.now();
  const week = rs.filter((r) => now - r.submittedAt.getTime() < 7 * DAY);
  const month = rs.filter((r) => now - r.submittedAt.getTime() < 30 * DAY);
  const avg30 = month.length ? Math.round(month.reduce((a, r) => a + r.percent, 0) / month.length) : null;
  const weekViol = week.reduce((a, r) => a + r.violations, 0);
  const noDirection = pupils.filter((p) => !directions.get(p.id)).length;

  const mySubjects = (me?.profileSubjects ?? []).filter((x) => SUBJECTS[x]);
  const bySubject = new Map<string, Bucket[]>();
  review.buckets.forEach((b) => bySubject.set(b.subject, [...(bySubject.get(b.subject) ?? []), b]));
  const subjectRows = Array.from(bySubject.entries()).map(([sub, bs]) => ({ sub, ...sumBuckets(bs), mine: mySubjects.includes(sub) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || a.pct - b.pct);
  const scope = mySubjects.length ? review.buckets.filter((b) => mySubjects.includes(b.subject)) : review.buckets;
  const scopeSum = sumBuckets(scope);
  const allSum = sumBuckets(review.buckets);

  const myTests = custom.filter((t) => t.createdBy === s.sid);
  const brokenDrafts = myTests.filter((t) => t.questions.some((q) => problemsOf(q).length)).length;

  const perStudent = pupils.map((p) => {
    const mine = rs.filter((r) => r.studentId === p.id);
    return { p, n: mine.length, avg: mine.length ? mine.reduce((a, r) => a + r.percent, 0) / mine.length : null, last: mine[0] };
  });
  const ranked = perStudent.filter((x) => x.avg != null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const top = ranked.slice(0, 5);
  const bottom = ranked.length > 5 ? ranked.slice(-5).reverse() : [];
  const neverTook = perStudent.filter((x) => x.n === 0).length;

  const alerts = [
    allSum.issues > 0 && { href: "/teacher/issues", icon: AlertTriangle, tone: "text-red-600 bg-red-50", text: tt("{n} сұрақта мұғалімдер қате белгіледі", { n: allSum.issues }) },
    allSum.auto > 0 && { href: "/teacher/issues", icon: Wand2, tone: "text-amber-700 bg-amber-50", text: tt("Авто-тексеру {n} сұрақта ақау тапты", { n: allSum.auto }) },
    brokenDrafts > 0 && { href: "/teacher/my-tests", icon: FilePlus2, tone: "text-amber-700 bg-amber-50", text: tt("{n} тестіңізде толық емес сұрақ бар", { n: brokenDrafts }) },
    weekViol > 0 && { href: "/teacher/class", icon: ShieldAlert, tone: "text-red-600 bg-red-50", text: tt("Осы аптада {n} бұзушылық тіркелді", { n: weekViol }) },
    noDirection > 0 && { href: "/teacher/class", icon: Compass, tone: "text-brand-700 bg-brand-50", text: tt("{n} оқушы бағытын әлі таңдамаған", { n: noDirection }) },
    neverTook > 0 && { href: "/teacher/class", icon: ClipboardList, tone: "text-brand-700 bg-brand-50", text: tt("{n} оқушы әлі бірде-бір тест тапсырмаған", { n: neverTook }) },
  ].filter(Boolean) as { href: string; icon: typeof AlertTriangle; tone: string; text: string }[];

  const first = s.name.split(" ").length > 1 ? s.name.split(" ")[1] : s.name;

  return (
    <>
      <PageHeader eyebrow={s.admin ? tt("Әкімші панелі") : tt("Мұғалім панелі")} title={tt("Сәлем, {name}!", { name: first })}
        desc={tt("Бүгін: {date}. Сыныптың жағдайы, тексеру барысы және сіздің тесттеріңіз — бір жерде.", { date: fmtDate(new Date(), false, lang) })}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/teacher/review" className="btn-outline"><ClipboardCheck className="size-4" />{tt("Сұрақтарды тексеру")}</Link>
            <Link href="/teacher/my-tests/new" className="btn-primary"><FilePlus2 className="size-4" />{tt("Жаңа тест")}</Link>
          </div>
        } />

      {acc?.initialPw && (
        <Link href="/profile" className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 animate-fade-up">
          <KeyRound className="size-5 shrink-0" />
          <span className="flex-1">{tt("Сіз әкімші берген бастапқы құпиясөзбен кірдіңіз. Қауіпсіздік үшін оны Профильде өзгертіңіз.")}</span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} label={tt("Оқушылар")} value={pupils.length} hint={tt("{n} бағыт таңдаған", { n: pupils.length - noDirection })} />
        <StatCard icon={ClipboardList} label={tt("Осы аптада тапсырылды")} value={week.length} hint={tt("барлығы {n} тест", { n: rs.length })} delay={60} />
        <StatCard icon={TrendingUp} label={tt("Орташа нәтиже (30 күн)")} value={avg30 == null ? "—" : `${avg30}%`} delay={120} />
        <StatCard icon={ClipboardCheck} label={mySubjects.length ? tt("Менің пәндерім тексерілді") : tt("Сұрақтар тексерілді")} value={`${scopeSum.pct}%`} hint={tt("{a} / {b} сұрақ", { a: scopeSum.ok + scopeSum.issues, b: scopeSum.total })} delay={180} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <FadeIn className="card p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">{tt("Тексеру барысы")}</h2>
            <Link href="/teacher/review" className="text-sm font-medium text-brand hover:underline">{tt("Барлығы")} →</Link>
          </div>
          <p className="mt-1 text-sm text-ink-soft">{tt("Импортталған сұрақтардың қаншасын мұғалімдер қарап шықты.")}</p>
          <ul className="mt-5 space-y-4">
            {subjectRows.slice(0, 8).map((r) => (
              <li key={r.sub}>
                <Link href={`/teacher/review?subject=${r.sub}`} className="group block">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium group-hover:text-brand">{tt(subjectName(r.sub))}{r.mine && <span className="chip ml-2 bg-brand-50 text-brand-700">{tt("менің пәнім")}</span>}</span>
                    <span className="flex items-center gap-3 text-xs text-ink-soft">
                      {r.issues > 0 && <span className="text-red-600">⚠ {r.issues}</span>}
                      <span className="tabular-nums">{r.ok + r.issues}/{r.total} · <b className="text-navy">{r.pct}%</b></span>
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-brand-50">
                    <span className="bg-emerald-500" style={{ width: `${r.total ? (r.ok / r.total) * 100 : 0}%` }} />
                    <span className="bg-red-500" style={{ width: `${r.total ? (r.issues / r.total) * 100 : 0}%` }} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </FadeIn>

        <FadeIn className="card p-6" delay={0.05}>
          <h2 className="font-semibold text-navy">{tt("Назар аударыңыз")}</h2>
          {alerts.length ? (
            <ul className="mt-4 space-y-2">
              {alerts.map((a) => (
                <li key={a.text}>
                  <Link href={a.href} className="flex items-center gap-3 rounded-xl p-2 text-sm hover:bg-canvas">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${a.tone}`}><a.icon className="size-4" /></span>
                    <span className="flex-1">{a.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-sm text-emerald-700">{tt("Бәрі тәртіпте ✓")}</p>}
        </FadeIn>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <FadeIn className="card p-6" delay={0.08}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">{tt("Соңғы нәтижелер")}</h2>
            <Link href="/teacher/class" className="text-sm font-medium text-brand hover:underline">{tt("Сынып шолуы")} →</Link>
          </div>
          {rs.length ? (
            <ul className="mt-4 divide-y divide-line">
              {rs.slice(0, 8).map((r) => (
                <li key={r.attemptId}>
                  <Link href={`/results/${encodeURIComponent(r.attemptId)}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.studentName}</span>
                      <span className="block truncate text-xs text-ink-faint">{tt(r.testTitle)} · {fmtDate(r.submittedAt, true, lang)}</span>
                    </span>
                    {r.violations > 0 && <span className="chip bg-red-50 text-red-700"><ShieldAlert className="size-3" />{r.violations}</span>}
                    <span className="tabular-nums text-ink-soft">{r.score}/{r.maxScore}</span>
                    <Pct value={r.percent} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-sm text-ink-soft">{tt("Әзірге нәтиже жоқ.")}</p>}
        </FadeIn>

        <FadeIn className="card p-6" delay={0.1}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">{tt("Менің тесттерім")}</h2>
            <Link href="/teacher/my-tests" className="text-sm font-medium text-brand hover:underline">{tt("Барлығы")} →</Link>
          </div>
          {myTests.length ? (
            <ul className="mt-4 divide-y divide-line">
              {myTests.slice(0, 5).map((t) => {
                const taken = new Set(results.filter((r) => r.testId === t.id).map((r) => r.studentId)).size;
                const broken = t.questions.some((q) => problemsOf(q).length);
                return (
                  <li key={t.id}>
                    <Link href={`/teacher/my-tests/${t.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{t.title}</span>
                        <span className="block text-xs text-ink-faint">{tt(subjectName(t.subject))} · {t.questions.length} {tt("сұрақ")} · {taken} {tt("оқушы тапсырды")}</span>
                      </span>
                      <span className={`chip ${broken ? "bg-amber-50 text-amber-800" : t.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{broken ? tt("Қателері бар") : t.active ? tt("Ашық") : tt("Жоба")}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-line p-6 text-center">
              <p className="text-sm text-ink-soft">{tt("Өз тестіңізді сайтта құрыңыз — сұрақтар, суреттер, дұрыс жауаптар.")}</p>
              <Link href="/teacher/my-tests/new" className="btn-primary mt-4"><FilePlus2 className="size-4" />{tt("Жаңа тест")}</Link>
            </div>
          )}
        </FadeIn>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <FadeIn className="card p-6" delay={0.12}>
          <h2 className="flex items-center gap-2 font-semibold text-navy"><Trophy className="size-4 text-amber-500" />{tt("Көшбасшылар")}</h2>
          <StudentList rows={top} empty={tt("Әзірге нәтиже жоқ.")} />
        </FadeIn>
        <FadeIn className="card p-6" delay={0.14}>
          <h2 className="flex items-center gap-2 font-semibold text-navy"><TrendingDown className="size-4 text-red-500" />{tt("Көмек керек")}</h2>
          <StudentList rows={bottom} empty={tt("Салыстыру үшін нәтиже аз.")} />
        </FadeIn>
      </div>
    </>
  );
}

function StudentList({ rows, empty }: { rows: { p: { id: string; fullName: string; photoUrl: string | null }; n: number; avg: number | null }[]; empty: string }) {
  if (!rows.length) return <p className="mt-4 text-sm text-ink-soft">{empty}</p>;
  return (
    <ul className="mt-4 divide-y divide-line">
      {rows.map((r) => (
        <li key={r.p.id}>
          <Link href={`/teacher/students/${encodeURIComponent(r.p.id)}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand">
            {r.p.photoUrl ? <img src={r.p.photoUrl} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{r.p.fullName.slice(0, 1)}</span>}
            <span className="flex-1 truncate font-medium">{r.p.fullName}</span>
            <span className="text-xs text-ink-faint">{r.n}×</span>
            {r.avg != null && <Pct value={r.avg} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
