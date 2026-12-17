import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, ClipboardCheck, PencilLine, Wand2 } from "lucide-react";
import { PageHeader, StatCard } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getStudent } from "@/lib/db";
import { reviewData, sumBuckets, type Bucket } from "@/lib/review-stats";
import { SUBJECTS, subjectName } from "@/lib/subjects";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Сұрақтарды тексеру" };
export const dynamic = "force-dynamic";

function Bar({ b }: { b: { total: number; ok: number; issues: number } }) {
  const ok = b.total ? (b.ok / b.total) * 100 : 0;
  const bad = b.total ? (b.issues / b.total) * 100 : 0;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-brand-50">
      <span className="bg-emerald-500" style={{ width: `${ok}%` }} />
      <span className="bg-red-500" style={{ width: `${bad}%` }} />
    </div>
  );
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ subject?: string; lang?: string }> }) {
  const tt = await getT();
  const s = await requireSession("teacher");
  const sp = await searchParams;
  const [{ buckets }, me] = await Promise.all([reviewData(), getStudent(s.sid)]);
  const mySubjects = me?.profileSubjects.filter((x) => SUBJECTS[x]) ?? [];
  const subjects = Array.from(new Set(buckets.map((b) => b.subject))).sort((a, b) => Number(mySubjects.includes(b)) - Number(mySubjects.includes(a)) || subjectName(a).localeCompare(subjectName(b), "kk"));
  const subject = sp.subject && subjects.includes(sp.subject) ? sp.subject : (mySubjects.find((x) => subjects.includes(x)) ?? subjects[0]);
  const langs = Array.from(new Set(buckets.filter((b) => b.subject === subject).map((b) => b.lang)));
  const lang = sp.lang === "ru" && langs.includes("ru") ? "ru" : (langs.includes("kk") ? "kk" : langs[0]);
  const list = buckets.filter((b) => b.subject === subject && b.lang === lang);
  const all = sumBuckets(buckets);
  const bySubject = new Map<string, Bucket[]>();
  buckets.forEach((b) => bySubject.set(b.subject, [...(bySubject.get(b.subject) ?? []), b]));

  return (
    <>
      <PageHeader eyebrow={tt("Мұғалім")} title={tt("Сұрақтарды тексеру")}
        desc={tt("Әр сұрақты ашып, дұрыс жауабын тексеріңіз: «Дұрыс», «Қате бар» немесе бірден түзетіңіз. Әр өзгеріс кім және қашан жасағанымен сақталады.")}
        action={<Link href="/teacher/issues" className="btn-outline"><AlertTriangle className="size-4" />{tt("Қателер тізімі")}</Link>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={ClipboardCheck} label={tt("Тексерілді")} value={`${all.pct}%`} hint={tt("{a} / {b} сұрақ", { a: all.ok + all.issues, b: all.total })} />
        <StatCard icon={AlertTriangle} label={tt("Белгіленген қате")} value={all.issues} delay={60} />
        <StatCard icon={PencilLine} label={tt("Түзетілген")} value={all.edited} delay={120} />
        <StatCard icon={Wand2} label={tt("Авто-тексеру ескертуі")} value={all.auto} hint={tt("жауап кілтінде ақау болуы мүмкін")} delay={180} />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {subjects.map((sub) => {
          const t = sumBuckets(bySubject.get(sub) ?? []);
          const on = sub === subject;
          return (
            <Link key={sub} href={`/teacher/review?subject=${sub}`}
              className={`card p-4 transition hover:shadow-lift ${on ? "ring-2 ring-brand" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-navy">{tt(subjectName(sub))}</span>
                {mySubjects.includes(sub) && <span className="chip bg-brand-50 text-brand-700">{tt("менің пәнім")}</span>}
              </div>
              <div className="mt-3"><Bar b={t} /></div>
              <div className="mt-2 flex justify-between text-xs text-ink-soft">
                <span>{t.pct}% · {t.total} {tt("сұрақ")}</span>
                <span className="flex gap-2">{t.issues > 0 && <span className="text-red-600">⚠ {t.issues}</span>}{t.auto > 0 && <span className="text-amber-700">✦ {t.auto}</span>}</span>
              </div>
            </Link>
          );
        })}
      </div>

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-navy">{tt(subjectName(subject ?? ""))} — {tt("нұсқалар")}</h2>
          {langs.length > 1 && (
            <div className="flex rounded-xl bg-canvas p-1 text-sm">
              {langs.map((l) => <Link key={l} href={`/teacher/review?subject=${subject}&lang=${l}`} className={`rounded-lg px-3 py-1.5 font-semibold ${l === lang ? "bg-white text-navy shadow-card" : "text-ink-soft"}`}>{l === "ru" ? "Русский" : "Қазақша"}</Link>)}
            </div>
          )}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((b) => {
            const done = b.ok + b.issues === b.total;
            return (
              <Link key={b.variant} href={`/teacher/review/${b.subject}/${b.variant}?lang=${b.lang}`} className="rounded-2xl border border-line p-4 transition hover:border-brand-200 hover:bg-brand-50/30">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{tt("{n}-нұсқа", { n: b.variant })}</span>
                  {done && !b.issues ? <CheckCircle2 className="size-5 text-emerald-600" /> : <span className="text-xs tabular-nums text-ink-faint">{b.ok + b.issues}/{b.total}</span>}
                </div>
                <div className="mt-3"><Bar b={b} /></div>
                <div className="mt-2 flex gap-3 text-xs">
                  {b.issues > 0 && <span className="text-red-600">⚠ {b.issues} {tt("қате")}</span>}
                  {b.auto > 0 && <span className="text-amber-700">✦ {b.auto} {tt("авто")}</span>}
                  {b.edited > 0 && <span className="text-violet-700">✎ {b.edited}</span>}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}
