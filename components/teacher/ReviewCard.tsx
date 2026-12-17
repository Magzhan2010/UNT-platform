"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, History, Loader2, Pencil, RotateCcw, Undo2 } from "lucide-react";
import { useT } from "@/components/Lang";
import { RichText } from "@/components/RichText";
import { QuestionEditor } from "./QuestionEditor";
import { editQuestionAction, resolveIssueAction, reviewAction, revertQuestionAction } from "@/app/(app)/teacher/actions";
import { parseMatch } from "@/lib/scoring";
import type { CQ } from "@/lib/qcheck";
import type { Question } from "@/lib/types";

export interface ReviewInfo { status: "ok" | "issue"; note: string; byName: string; at: string }
export interface EditInfo { byName: string; at: string; history: { at: string; byName: string; note?: string; fields: string[] }[] }

const TYPE_LABEL: Record<string, string> = { single: "Бір жауап", multi: "Бірнеше жауап", match: "Сәйкестендіру" };
const FIELD_LABEL: Record<string, string> = { text: "мәтін", options: "нұсқалар", answer: "жауап", type: "түрі", items: "элементтер", image: "сурет" };

function when(iso: string) {
  return new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Qyzylorda", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function ReviewCard({ q, review, edit, problems, admin }: { q: Question; review?: ReviewInfo; edit?: EditInfo; problems: string[]; admin: boolean }) {
  const tt = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"view" | "issue" | "edit">("view");
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<CQ>({ type: q.type, text: q.text, image: q.image, options: q.options, items: q.items, answer: q.answer });
  const [err, setErr] = useState("");
  const [showHist, setShowHist] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setErr("");
    start(async () => {
      const r = await fn();
      if (!r.ok) { setErr(r.error ?? "Қате"); return; }
      after?.();
      router.refresh();
    });
  };

  const correct = new Set(q.type === "match" ? [] : q.answer.split(","));
  const match = q.type === "match" ? parseMatch(q.answer) : {};
  const tone = review?.status === "issue" ? "border-red-200 ring-1 ring-red-100" : review?.status === "ok" ? "border-emerald-200" : problems.length ? "border-amber-300" : "border-line";

  return (
    <article id={q.id} className={`card scroll-mt-24 border ${tone} p-5 sm:p-6`}>
      <header className="flex flex-wrap items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-navy text-sm font-bold text-white">{q.num}</span>
        <span className="chip bg-brand-50 text-brand-700">{tt(TYPE_LABEL[q.type])}</span>
        {review?.status === "ok" && <span className="chip bg-emerald-50 text-emerald-700"><Check className="size-3" />{tt("Тексерілді")} · {review.byName}</span>}
        {review?.status === "issue" && <span className="chip bg-red-50 text-red-700"><AlertTriangle className="size-3" />{tt("Қате белгіленді")} · {review.byName}</span>}
        {edit && <button type="button" onClick={() => setShowHist((v) => !v)} className="chip bg-violet-50 text-violet-700 hover:bg-violet-100"><History className="size-3" />{tt("Түзетілген")} · {edit.byName}</button>}
        {problems.length > 0 && <span className="chip bg-amber-50 text-amber-800"><AlertTriangle className="size-3" />{tt("Авто-тексеру")}</span>}
        <span className="ml-auto text-xs text-ink-faint">{q.id}</span>
      </header>

      {review?.status === "issue" && <p className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800"><b>{tt("Ескерту:")}</b> {review.note}</p>}
      {problems.length > 0 && <ul className="mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">{problems.map((p) => <li key={p}>• {tt(p)}</li>)}</ul>}
      {showHist && edit && (
        <ol className="mt-3 space-y-1 rounded-xl bg-violet-50/60 px-4 py-3 text-xs text-violet-900">
          {edit.history.map((h, i) => (
            <li key={i}>{when(h.at)} — <b>{h.byName}</b>: {h.fields.length ? h.fields.map((f) => tt(FIELD_LABEL[f] ?? f)).join(", ") : ""}{h.note ? ` — «${h.note}»` : ""}</li>
          ))}
        </ol>
      )}

      {mode === "edit" ? (
        <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/30 p-4">
          <QuestionEditor value={draft} onChange={setDraft} compact />
          <input value={note} onChange={(e) => setNote(e.target.value)} className="input mt-4" placeholder={tt("Не түзетілді? (міндетті емес)")} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => editQuestionAction(q.id, draft, note), () => { setMode("view"); setNote(""); })} className="btn-primary">
              {pending && <Loader2 className="size-4 animate-spin" />}{tt("Түзетуді сақтау")}
            </button>
            <button type="button" onClick={() => setMode("view")} className="btn-ghost">{tt("Болдырмау")}</button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {q.text.trim() && <RichText text={q.text} code={q.subject === "informatics"} className="space-y-2 text-[15px] leading-relaxed" />}
          {q.image && <img src={q.image} alt="" className="w-full max-w-2xl rounded-xl border border-line bg-white" />}
          {q.type === "match" && (
            <ol className="space-y-1.5 text-sm">
              {q.items.map((it, i) => (
                <li key={i} className="flex gap-2 rounded-lg bg-canvas px-3 py-2"><b>{i + 1}.</b><span className="flex-1">{it}</span><span className="font-semibold text-emerald-700">→ {match[String(i + 1)] ?? "?"}</span></li>
              ))}
            </ol>
          )}
          <ul className="grid gap-2 sm:grid-cols-2">
            {Object.entries(q.options).map(([l, v]) => (
              <li key={l} className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-sm ${correct.has(l) ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-line"}`}>
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${correct.has(l) ? "bg-emerald-600 text-white" : "bg-canvas text-ink-soft"}`}>{l}</span>
                <span className="pt-0.5">{v}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-faint">{tt("Дұрыс жауап:")} <b className="text-emerald-700">{q.answer || "—"}</b></p>
        </div>
      )}

      {mode === "issue" && (
        <div className="mt-4 rounded-2xl border border-red-100 bg-red-50/40 p-4">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="input h-auto py-2" placeholder={tt("Қате неде? Мысалы: дұрыс жауап C емес, B")} autoFocus />
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => reviewAction(q.id, "issue", note), () => { setMode("view"); setNote(""); })} className="btn bg-red-600 text-white hover:bg-red-700">
              {pending && <Loader2 className="size-4 animate-spin" />}{tt("Қатені жіберу")}
            </button>
            <button type="button" onClick={() => setMode("view")} className="btn-ghost">{tt("Болдырмау")}</button>
          </div>
        </div>
      )}

      {mode === "view" && (
        <footer className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {review?.status !== "ok" && (
            <button type="button" disabled={pending} onClick={() => run(() => reviewAction(q.id, "ok", ""))} className="btn h-9 bg-emerald-600 text-white hover:bg-emerald-700">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{tt("Дұрыс")}
            </button>
          )}
          {review?.status !== "issue" && <button type="button" onClick={() => setMode("issue")} className="btn-outline h-9 text-red-700"><AlertTriangle className="size-4" />{tt("Қате бар")}</button>}
          <button type="button" onClick={() => { setDraft({ type: q.type, text: q.text, image: q.image, options: q.options, items: q.items, answer: q.answer }); setMode("edit"); }} className="btn-outline h-9"><Pencil className="size-4" />{tt("Түзету")}</button>
          {review?.status === "issue" && <button type="button" disabled={pending} onClick={() => run(() => resolveIssueAction(q.id))} className="btn-outline h-9"><Check className="size-4" />{tt("Шешілді")}</button>}
          {review && <button type="button" disabled={pending} onClick={() => run(() => reviewAction(q.id, "clear", ""))} className="btn-ghost h-9 text-xs"><Undo2 className="size-3.5" />{tt("Белгіні алу")}</button>}
          {admin && edit && <button type="button" disabled={pending} onClick={() => { if (confirm(tt("Түпнұсқа нұсқасына қайтарамыз ба?"))) run(() => revertQuestionAction(q.id)); }} className="btn-ghost h-9 text-xs text-violet-700"><RotateCcw className="size-3.5" />{tt("Түпнұсқаға қайтару")}</button>}
          {err && <span className="text-sm text-red-600">{tt(err)}</span>}
        </footer>
      )}
    </article>
  );
}
