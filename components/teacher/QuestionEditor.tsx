"use client";
import { useRef, useState, useTransition } from "react";
import { ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { useT } from "@/components/Lang";
import { uploadImageAction } from "@/app/(app)/teacher/actions";
import { parseMatch } from "@/lib/scoring";
import { problemsOf, type CQ } from "@/lib/qcheck";
import type { QType } from "@/lib/types";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function emptyQ(type: QType = "single"): CQ {
  const n = type === "multi" ? 6 : type === "match" ? 4 : 4;
  return { type, text: "", image: "", options: Object.fromEntries(LETTERS.slice(0, n).map((l) => [l, ""])), items: type === "match" ? ["", ""] : [], answer: "" };
}

export function QuestionEditor({ value, onChange, compact = false }: { value: CQ; onChange: (q: CQ) => void; compact?: boolean }) {
  const tt = useT();
  const [uploading, startUpload] = useTransition();
  const [upErr, setUpErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const q = value;
  const letters = LETTERS.filter((l) => l in q.options);
  const set = (patch: Partial<CQ>) => onChange({ ...q, ...patch });

  const setType = (type: QType) => {
    if (type === q.type) return;
    const options = { ...q.options };
    const want = type === "multi" ? 6 : 4;
    for (const l of LETTERS.slice(0, want)) if (!(l in options)) options[l] = "";
    set({ type, options, answer: "", items: type === "match" ? (q.items.length ? q.items : ["", ""]) : [] });
  };
  const addOption = () => {
    const next = LETTERS.find((l) => !(l in q.options));
    if (next) set({ options: { ...q.options, [next]: "" } });
  };
  const removeOption = (l: string) => {
    const options = { ...q.options };
    delete options[l];
    // re-letter so options stay A, B, C… without gaps
    const vals = LETTERS.filter((x) => x in options).map((x) => options[x]);
    const renamed = Object.fromEntries(vals.map((v, i) => [LETTERS[i], v]));
    set({ options: renamed, answer: "" });
  };
  const chosen = new Set(q.answer.split(",").filter(Boolean));
  const toggleMulti = (l: string) => {
    const s = new Set(chosen);
    if (s.has(l)) s.delete(l); else s.add(l);
    set({ answer: Array.from(s).sort().join(",") });
  };
  const match = parseMatch(q.answer);
  const setMatch = (item: number, l: string) => {
    const m = { ...match, [String(item + 1)]: l };
    set({ answer: Object.entries(m).filter(([, v]) => v).sort(([a], [b]) => Number(a) - Number(b)).map(([k, v]) => `${k}-${v}`).join(",") });
  };

  const upload = (f: File) => {
    setUpErr("");
    const fd = new FormData();
    fd.set("file", f);
    startUpload(async () => {
      const r = await uploadImageAction(fd);
      if (r.ok) set({ image: r.url }); else setUpErr(r.error);
    });
  };

  const problems = problemsOf({ ...q, options: Object.fromEntries(Object.entries(q.options).filter(([, v]) => v.trim())) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="label mr-1">{tt("Сұрақ түрі")}</span>
        {([["single", "Бір жауап"], ["multi", "Бірнеше жауап"], ["match", "Сәйкестендіру"]] as const).map(([t, label]) => (
          <button key={t} type="button" onClick={() => setType(t)}
            className={`chip h-8 border px-3 text-[13px] ${q.type === t ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft hover:border-brand-200"}`}>
            {tt(label)}
          </button>
        ))}
        <span className="text-xs text-ink-faint">{q.type === "single" ? tt("1 балл") : tt("2 балл")}</span>
      </div>

      <div>
        <label className="label">{tt("Сұрақ мәтіні")}</label>
        <textarea value={q.text} onChange={(e) => set({ text: e.target.value })} rows={compact ? 3 : 4}
          className="input mt-1.5 h-auto py-2.5 leading-relaxed" placeholder={tt("Сұрақты жазыңыз. Кесте үшін: | A | B | жолдары")} />
      </div>

      <div className="flex flex-wrap items-start gap-3">
        {q.image ? (
          <div className="relative">
            <img src={q.image} alt="" className="max-h-56 max-w-full rounded-xl border border-line bg-white" />
            <button type="button" onClick={() => set({ image: "" })} className="absolute right-2 top-2 grid size-7 place-items-center rounded-lg bg-white/90 text-red-600 shadow" aria-label={tt("Суретті алып тастау")}><X className="size-4" /></button>
          </div>
        ) : null}
        <button type="button" onClick={() => file.current?.click()} className="btn-outline h-9" disabled={uploading}>
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          {q.image ? tt("Суретті ауыстыру") : tt("Сурет қосу")}
        </button>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        {upErr && <p className="text-sm text-red-600">{tt(upErr)}</p>}
      </div>

      {q.type === "match" && (
        <div>
          <label className="label">{tt("Сол жақ элементтер (1, 2, …)")}</label>
          <div className="mt-1.5 space-y-2">
            {q.items.map((it, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-sm font-semibold text-ink-soft">{i + 1}.</span>
                <input value={it} onChange={(e) => { const items = [...q.items]; items[i] = e.target.value; set({ items }); }} className="input h-10" />
                <select value={match[String(i + 1)] ?? ""} onChange={(e) => setMatch(i, e.target.value)} className="input h-10 w-28" aria-label={tt("Жауап")}>
                  <option value="">→ ?</option>
                  {letters.map((l) => <option key={l} value={l}>→ {l}</option>)}
                </select>
                <button type="button" onClick={() => set({ items: q.items.filter((_, j) => j !== i), answer: "" })} className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label={tt("Өшіру")}><Trash2 className="size-4" /></button>
              </div>
            ))}
            {q.items.length < 6 && <button type="button" onClick={() => set({ items: [...q.items, ""] })} className="btn-ghost h-8 px-2 text-xs"><Plus className="size-3.5" />{tt("Элемент қосу")}</button>}
          </div>
        </div>
      )}

      <div>
        <label className="label">{q.type === "match" ? tt("Оң жақ нұсқалар") : q.type === "multi" ? tt("Нұсқалар — дұрыстарының бәрін белгілеңіз") : tt("Нұсқалар — дұрысын белгілеңіз")}</label>
        <div className="mt-1.5 space-y-2">
          {letters.map((l) => {
            const right = q.type === "single" ? q.answer === l : q.type === "multi" ? chosen.has(l) : false;
            return (
              <div key={l} className={`flex items-center gap-2 rounded-xl border p-1.5 pl-2 ${right ? "border-emerald-300 bg-emerald-50/60" : "border-line bg-white"}`}>
                {q.type === "single" && <input type="radio" checked={right} onChange={() => set({ answer: l })} className="size-4 accent-emerald-600" aria-label={tt("Дұрыс жауап")} />}
                {q.type === "multi" && <input type="checkbox" checked={right} onChange={() => toggleMulti(l)} className="size-4 accent-emerald-600" aria-label={tt("Дұрыс жауап")} />}
                <span className="w-5 text-sm font-bold text-ink-soft">{l}</span>
                <input value={q.options[l]} onChange={(e) => set({ options: { ...q.options, [l]: e.target.value } })} className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-[15px] outline-none focus:bg-white" />
                <button type="button" onClick={() => removeOption(l)} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label={tt("Өшіру")}><Trash2 className="size-4" /></button>
              </div>
            );
          })}
          {letters.length < 6 && <button type="button" onClick={addOption} className="btn-ghost h-8 px-2 text-xs"><Plus className="size-3.5" />{tt("Нұсқа қосу")}</button>}
        </div>
      </div>

      {problems.length > 0 && (
        <ul className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {problems.map((p) => <li key={p}>• {tt(p)}</li>)}
        </ul>
      )}
    </div>
  );
}
