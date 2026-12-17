import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { RichText } from "@/components/RichText";
import { ReviewCard, type EditInfo, type ReviewInfo } from "@/components/teacher/ReviewCard";
import { requireSession } from "@/lib/auth";
import { getAllEdits, getReviewBucket } from "@/lib/content";
import { getContexts, getQuestions } from "@/lib/db";
import { sectionQuestions } from "@/lib/exam";
import { isBaseVariant, warningsOf } from "@/lib/review-stats";
import { subjectName } from "@/lib/subjects";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Нұсқаны тексеру" };
export const dynamic = "force-dynamic";

const FILTERS = [["all", "Барлығы"], ["todo", "Тексерілмеген"], ["issue", "Қателер"], ["auto", "Авто-ескерту"], ["edited", "Түзетілген"]] as const;

export default async function VariantReview({ params, searchParams }: { params: Promise<{ subject: string; variant: string }>; searchParams: Promise<{ lang?: string; f?: string }> }) {
  const tt = await getT();
  const s = await requireSession("teacher");
  const { subject, variant: vs } = await params;
  const sp = await searchParams;
  const variant = Number(vs);
  const lang = sp.lang === "ru" ? "ru" : "kk";
  if (!Number.isFinite(variant) || !isBaseVariant(variant)) notFound();
  const [all, contexts, bucket, edits] = await Promise.all([getQuestions(), getContexts(), getReviewBucket(subject, variant, lang), getAllEdits()]);
  const qs = sectionQuestions(all, subject, variant, lang);
  if (!qs.length) notFound();
  const variants = Array.from(new Set(all.filter((q) => q.subject === subject && q.lang === lang && isBaseVariant(q.variant)).map((q) => q.variant))).sort((a, b) => a - b);
  const idx = variants.indexOf(variant);
  const prev = variants[idx - 1];
  const next = variants[idx + 1];

  const rows = qs.map((q) => {
    const r = bucket[q.id];
    const e = edits.get(q.id);
    const review: ReviewInfo | undefined = r ? { status: r.status, note: r.note, byName: r.byName, at: r.at } : undefined;
    const edit: EditInfo | undefined = e ? {
      byName: e.byName, at: e.at,
      history: e.history.map((h) => ({ at: h.at, byName: h.byName, note: h.note, fields: Object.keys(h.after) })),
    } : undefined;
    return { q, review, edit, problems: warningsOf(q, Boolean(r)) };
  });
  const f = FILTERS.some(([k]) => k === sp.f) ? sp.f : "all";
  const shown = rows.filter((r) => f === "all" || (f === "todo" && !r.review) || (f === "issue" && r.review?.status === "issue") || (f === "auto" && r.problems.length) || (f === "edited" && r.edit));
  const done = rows.filter((r) => r.review).length;
  const pct = Math.round((done / rows.length) * 100);
  const base = `/teacher/review/${subject}/${variant}?lang=${lang}`;
  const seenCtx = new Set<string>();

  return (
    <>
      <Link href={`/teacher/review?subject=${subject}&lang=${lang}`} className="btn-ghost -ml-3 mb-2 h-8 px-3 text-xs"><ArrowLeft className="size-3.5" />{tt("Барлық нұсқалар")}</Link>
      <div className="sticky top-14 z-20 -mx-4 mb-6 border-b border-line bg-canvas/90 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <p className="eyebrow">{lang === "ru" ? "Русский" : "Қазақша"} · {tt("Сұрақтарды тексеру")}</p>
            <h1 className="text-xl font-bold text-navy sm:text-2xl">{tt(subjectName(subject))} — {tt("{n}-нұсқа", { n: variant })}</h1>
          </div>
          <div className="flex items-center gap-1">
            {prev != null ? <Link href={`/teacher/review/${subject}/${prev}?lang=${lang}`} className="btn-outline h-9 px-3"><ChevronLeft className="size-4" />{prev}</Link> : null}
            {next != null ? <Link href={`/teacher/review/${subject}/${next}?lang=${lang}`} className="btn-outline h-9 px-3">{next}<ChevronRight className="size-4" /></Link> : null}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="mr-3 flex min-w-40 flex-1 items-center gap-3 sm:max-w-xs">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
            <span className="text-xs font-semibold tabular-nums text-ink-soft">{done}/{rows.length}</span>
          </div>
          {FILTERS.map(([k, label]) => (
            <Link key={k} href={k === "all" ? base : `${base}&f=${k}`} className={`chip h-8 border px-3 text-[13px] ${f === k ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft"}`}>{tt(label)}</Link>
          ))}
        </div>
      </div>

      <div className="space-y-5">
        {shown.map(({ q, review, edit, problems }) => {
          const ctx = q.contextId && !seenCtx.has(q.contextId) ? contexts.get(q.contextId) : undefined;
          if (q.contextId) seenCtx.add(q.contextId);
          return (
            <div key={q.id} className="space-y-3">
              {ctx && (
                <details className="card p-5" open={f === "all"}>
                  <summary className="cursor-pointer font-semibold text-navy">{ctx.title || tt("Мәтін")}</summary>
                  <RichText text={ctx.text} className="mt-3 space-y-2 text-sm leading-relaxed text-ink-soft" />
                </details>
              )}
              <ReviewCard q={q} review={review} edit={edit} problems={problems} admin={Boolean(s.admin)} />
            </div>
          );
        })}
        {!shown.length && <p className="card p-8 text-center text-sm text-ink-soft">{tt("Бұл сүзгі бойынша сұрақ жоқ")}</p>}
      </div>
    </>
  );
}
