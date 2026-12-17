import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, History, Wand2 } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { reviewData, warningsOf } from "@/lib/review-stats";
import { reviewKey } from "@/lib/content";
import { questionTitle } from "@/lib/answer-format";
import { subjectName } from "@/lib/subjects";
import { getLang, getT } from "@/lib/i18n-server";
import { fmtDate } from "@/lib/stats";

export const metadata: Metadata = { title: "Қателер тізімі" };
export const dynamic = "force-dynamic";

export default async function IssuesPage() {
  const tt = await getT();
  const lang = await getLang();
  await requireSession("teacher");
  const { questions, reviews, edits } = await reviewData();
  const byId = new Map(questions.map((q) => [q.id, q]));
  const link = (qid: string) => { const q = byId.get(qid); return q ? `/teacher/review/${q.subject}/${q.variant}?lang=${q.lang}#${encodeURIComponent(qid)}` : "#"; };
  const label = (qid: string) => { const q = byId.get(qid); return q ? `${tt(subjectName(q.subject))} · ${tt("{n}-нұсқа", { n: q.variant })} · №${q.num}${q.lang === "ru" ? " · RU" : ""}` : qid; };

  const issues = questions.flatMap((q) => {
    const r = reviews.get(reviewKey(q.subject, q.variant, q.lang))?.[q.id];
    return r?.status === "issue" ? [{ q, r }] : [];
  }).sort((a, b) => b.r.at.localeCompare(a.r.at));
  const auto = questions.map((q) => ({ q, p: warningsOf(q, Boolean(reviews.get(reviewKey(q.subject, q.variant, q.lang))?.[q.id])) })).filter((x) => x.p.length);
  const log = Array.from(edits.values()).flatMap((e) => e.history.map((h) => ({ qid: e.qid, ...h }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);

  return (
    <>
      <PageHeader eyebrow={tt("Сұрақтарды тексеру")} title={tt("Қателер мен өзгерістер")}
        desc={tt("Мұғалімдер белгілеген қателер, автоматты тексеру тапқан ақаулар және соңғы түзетулер журналы.")} />

      <section className="card p-6">
        <h2 className="flex items-center gap-2 font-semibold text-navy"><AlertTriangle className="size-4 text-red-600" />{tt("Ашық қателер")} <span className="chip bg-red-50 text-red-700">{issues.length}</span></h2>
        {issues.length ? (
          <ul className="mt-4 divide-y divide-line">
            {issues.map(({ q, r }) => (
              <li key={q.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-faint">{label(q.id)}</p>
                  <p className="mt-0.5 truncate text-sm">{questionTitle(q)}</p>
                  <p className="mt-1 text-sm text-red-700">«{r.note}» — {r.byName}, {fmtDate(new Date(r.at), true, lang)}</p>
                </div>
                <Link href={link(q.id)} className="btn-outline h-9">{tt("Ашу")}<ArrowRight className="size-4" /></Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={AlertTriangle} title={tt("Ашық қате жоқ")} desc={tt("Мұғалімдер қате белгілесе, осында шығады.")} />}
      </section>

      <section className="card mt-6 p-6">
        <h2 className="flex items-center gap-2 font-semibold text-navy"><Wand2 className="size-4 text-amber-600" />{tt("Автоматты тексеру")} <span className="chip bg-amber-50 text-amber-800">{auto.length}</span></h2>
        <p className="mt-1 text-sm text-ink-soft">{tt("Жауап кілті нұсқаларға сәйкес келмейтін, толық емес немесе импорт кезінде тексеруге белгіленген сұрақтар.")}</p>
        {auto.length ? (
          <ul className="mt-4 divide-y divide-line">
            {auto.slice(0, 200).map(({ q, p }) => (
              <li key={q.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-faint">{label(q.id)}</p>
                  <p className="mt-1 text-sm text-amber-800">{p.join("; ")}</p>
                </div>
                <Link href={link(q.id)} className="btn-outline h-9">{tt("Ашу")}<ArrowRight className="size-4" /></Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-4 text-sm text-emerald-700">{tt("Ақау табылмады.")}</p>}
      </section>

      <section className="card mt-6 p-6">
        <h2 className="flex items-center gap-2 font-semibold text-navy"><History className="size-4 text-violet-600" />{tt("Түзетулер журналы")}</h2>
        {log.length ? (
          <ul className="mt-4 divide-y divide-line text-sm">
            {log.map((h, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="w-32 shrink-0 text-xs tabular-nums text-ink-faint">{fmtDate(new Date(h.at), true, lang)}</span>
                <b className="shrink-0">{h.byName}</b>
                <Link href={link(h.qid)} className="min-w-0 flex-1 truncate text-brand hover:underline">{label(h.qid)}</Link>
                <span className="text-xs text-ink-soft">{Object.keys(h.after).length ? Object.keys(h.after).join(", ") : tt("қайтарылды")}{h.note ? ` — «${h.note}»` : ""}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-4 text-sm text-ink-soft">{tt("Әзірге түзету жоқ.")}</p>}
      </section>
    </>
  );
}
