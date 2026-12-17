"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Copy, Eye, FileSpreadsheet, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useT } from "@/components/Lang";
import { emptyQ, QuestionEditor } from "./QuestionEditor";
import { deleteTestAction, parseQuestionsAction, saveTestAction, type TestDraft } from "@/app/(app)/teacher/actions";
import { problemsOf, type CQ } from "@/lib/qcheck";
import { SUBJECTS } from "@/lib/subjects";
import type { QType } from "@/lib/types";

const clean = (q: CQ) => ({ ...q, options: Object.fromEntries(Object.entries(q.options).filter(([, v]) => v.trim())) });

export function TestEditor({ initial, canEdit, author }: { initial: TestDraft; canEdit: boolean; author?: string }) {
  const tt = useT();
  const router = useRouter();
  const [d, setD] = useState<TestDraft>(initial);
  const [open, setOpen] = useState<number | null>(initial.questions.length ? null : -1);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string; list?: string[] }>({});
  const [pending, start] = useTransition();
  const [importOpen, setImportOpen] = useState(false);
  const [paste, setPaste] = useState("");

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = (patch: Partial<TestDraft>) => { setD((x) => ({ ...x, ...patch })); setDirty(true); };
  const setQ = (i: number, q: CQ) => set({ questions: d.questions.map((x, j) => (j === i ? q : x)) });
  const addQ = (type: QType) => { set({ questions: [...d.questions, emptyQ(type)] }); setOpen(d.questions.length); };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= d.questions.length) return;
    const qs = [...d.questions];
    [qs[i], qs[j]] = [qs[j], qs[i]];
    set({ questions: qs });
    setOpen(j);
  };
  const bad = useMemo(() => d.questions.map((q) => problemsOf(clean(q))), [d.questions]);
  const badCount = bad.filter((p) => p.length).length;
  const points = d.questions.reduce((a, q) => a + (q.type === "single" ? 1 : q.type === "match" ? Math.max(q.items.length, 1) : 2), 0);

  const save = () => start(async () => {
    setMsg({});
    const r = await saveTestAction(d);
    if (!r.ok) { setMsg({ err: r.error }); return; }
    setDirty(false);
    if (r.problems.length) setMsg({ err: tt("Сақталды, бірақ {n} сұрақта қате бар — тест оқушыларға ашылмайды.", { n: r.problems.length }) });
    else setMsg({ ok: d.active ? tt("Сақталды. Тест оқушыларға ашық.") : tt("Сақталды (жоба).") });
    if (!d.id) router.replace(`/teacher/my-tests/${r.id}`);
    else router.refresh();
    setD((x) => ({ ...x, id: r.id }));
  });

  const doImport = () => start(async () => {
    const r = await parseQuestionsAction(paste);
    if (!r.ok) { setMsg({ err: r.error }); return; }
    set({ questions: [...d.questions, ...r.questions] });
    setMsg({ ok: tt("{n} сұрақ қосылды", { n: r.questions.length }), list: r.errors });
    setImportOpen(false);
    setPaste("");
  });

  const remove = () => {
    if (!d.id || !confirm(tt("Тестті жоямыз ба? Оқушылардың бұрынғы нәтижелері сақталады."))) return;
    start(async () => {
      const r = await deleteTestAction(d.id!);
      if (!r.ok) { setMsg({ err: r.error }); return; }
      setDirty(false);
      router.push("/teacher/my-tests");
    });
  };

  return (
    <div className="pb-24">
      <Link href="/teacher/my-tests" className="btn-ghost -ml-3 mb-2 h-8 px-3 text-xs"><ArrowLeft className="size-3.5" />{tt("Менің тесттерім")}</Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{d.id ? tt("Тест редакторы") : tt("Жаңа тест")}</p>
          <h1 className="mt-1 text-2xl font-bold text-navy">{d.title || tt("Атауы жоқ тест")}</h1>
          {author && <p className="mt-1 text-sm text-ink-soft">{tt("Авторы")}: {author}</p>}
        </div>
        {d.id && d.active && !dirty && <Link href={`/exam/${d.id}`} className="btn-outline"><Eye className="size-4" />{tt("Оқушы ретінде көру")}</Link>}
      </div>

      {!canEdit && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{tt("Бұл тестті авторы немесе әкімші ғана өзгерте алады. Сіз тек қарай аласыз.")}</p>}

      <fieldset disabled={!canEdit} className="space-y-6">
        <section className="card grid gap-4 p-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2">
            <label className="label">{tt("Тест атауы")}</label>
            <input value={d.title} onChange={(e) => set({ title: e.target.value })} className="input mt-1.5" placeholder={tt("Мысалы: Органикалық химия — тақырыптық тест")} />
          </div>
          <div>
            <label className="label">{tt("Пән")}</label>
            <select value={d.subject} onChange={(e) => set({ subject: e.target.value })} className="input mt-1.5">
              {Object.values(SUBJECTS).map((s) => <option key={s.id} value={s.id}>{tt(s.name)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{tt("Тест тілі")}</label>
            <select value={d.lang} onChange={(e) => set({ lang: e.target.value === "ru" ? "ru" : "kk" })} className="input mt-1.5">
              <option value="kk">Қазақша</option><option value="ru">Русский</option>
            </select>
          </div>
          <div>
            <label className="label">{tt("Уақыты (минут)")}</label>
            <input type="number" min={5} max={300} value={d.durationMin} onChange={(e) => set({ durationMin: Number(e.target.value) })} className="input mt-1.5" />
          </div>
          <div>
            <label className="label">{tt("Әрекет саны")}</label>
            <input type="number" min={1} max={10} value={d.attemptsAllowed} onChange={(e) => set({ attemptsAllowed: Number(e.target.value) })} className="input mt-1.5" />
          </div>
          <div>
            <label className="label">{tt("Ашылады")}</label>
            <input type="datetime-local" value={d.openFrom} onChange={(e) => set({ openFrom: e.target.value })} className="input mt-1.5" />
          </div>
          <div>
            <label className="label">{tt("Жабылады")}</label>
            <input type="datetime-local" value={d.closeAt} onChange={(e) => set({ closeAt: e.target.value })} className="input mt-1.5" />
          </div>
          <div className="md:col-span-2">
            <label className="label">{tt("Дұрыс жауаптарды көрсету")}</label>
            <select value={d.showAnswers} onChange={(e) => set({ showAnswers: e.target.value as TestDraft["showAnswers"] })} className="input mt-1.5">
              <option value="immediately">{tt("Тест біткен соң бірден")}</option>
              <option value="after_close">{tt("Тест жабылғаннан кейін")}</option>
              <option value="never">{tt("Көрсетпеу")}</option>
            </select>
          </div>
          <label className="flex items-center gap-2.5 text-sm md:pt-7"><input type="checkbox" checked={d.shuffleOptions} onChange={(e) => set({ shuffleOptions: e.target.checked })} className="size-4 accent-brand" />{tt("Нұсқаларды араластыру")}</label>
          <label className="flex items-center gap-2.5 text-sm font-semibold md:pt-7"><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} className="size-4 accent-emerald-600" />{tt("Оқушыларға ашық")}</label>
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-navy">{tt("Сұрақтар")}</h2>
            <span className="chip bg-brand-50 text-brand-700">{d.questions.length} · {points} {tt("балл")}</span>
            {badCount > 0 && <span className="chip bg-amber-50 text-amber-800"><AlertTriangle className="size-3" />{tt("{n} сұрақ толық емес", { n: badCount })}</span>}
            <button type="button" onClick={() => setImportOpen((v) => !v)} className="btn-ghost ml-auto h-9"><FileSpreadsheet className="size-4" />{tt("Excel / Sheets-тен қою")}</button>
          </div>

          {importOpen && (
            <div className="card mb-4 p-5">
              <p className="text-sm text-ink-soft">{tt("Кестеден жолдарды көшіріп, осында қойыңыз. Бағандар: сұрақ | A | B | C | D | E | F | жауап (мыс. B немесе A,C). Бірінші жол тақырып болса, ол өткізіледі.")}</p>
              <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} className="input mt-3 h-auto py-2 font-mono text-[13px]" placeholder={"сұрақ\tA\tB\tC\tD\t\t\tжауап\nСудың формуласы\tH2O\tCO2\tO2\tNaCl\t\t\tA"} />
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={doImport} disabled={pending || !paste.trim()} className="btn-primary">{pending && <Loader2 className="size-4 animate-spin" />}{tt("Сұрақтарды қосу")}</button>
                <button type="button" onClick={() => setImportOpen(false)} className="btn-ghost">{tt("Болдырмау")}</button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {d.questions.map((q, i) => {
              const p = bad[i];
              const isOpen = open === i;
              return (
                <div key={i} className={`card overflow-hidden ${p.length ? "border-amber-300" : ""}`}>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <button type="button" onClick={() => setOpen(isOpen ? null : i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-navy text-sm font-bold text-white">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{q.text.split("\n")[0] || (q.image ? tt("Суреттегі тапсырма") : <i className="text-ink-faint">{tt("Мәтін жоқ")}</i>)}</span>
                      {p.length ? <AlertTriangle className="size-4 shrink-0 text-amber-600" /> : <Check className="size-4 shrink-0 text-emerald-600" />}
                      <ChevronDown className={`size-4 shrink-0 text-ink-faint transition ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    <div className="flex shrink-0 gap-0.5">
                      <button type="button" onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-lg text-ink-faint hover:bg-brand-50" aria-label={tt("Жоғары")}><ArrowUp className="size-4" /></button>
                      <button type="button" onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-lg text-ink-faint hover:bg-brand-50" aria-label={tt("Төмен")}><ArrowDown className="size-4" /></button>
                      <button type="button" onClick={() => { const qs = [...d.questions]; qs.splice(i + 1, 0, structuredClone(q)); set({ questions: qs }); setOpen(i + 1); }} className="grid size-8 place-items-center rounded-lg text-ink-faint hover:bg-brand-50" aria-label={tt("Көшірме")}><Copy className="size-4" /></button>
                      <button type="button" onClick={() => { if (confirm(tt("Сұрақты өшіреміз бе?"))) { set({ questions: d.questions.filter((_, j) => j !== i) }); setOpen(null); } }} className="grid size-8 place-items-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label={tt("Өшіру")}><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                  {isOpen && <div className="border-t border-line p-5"><QuestionEditor value={q} onChange={(nq) => setQ(i, nq)} /></div>}
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => addQ("single")} className="btn-outline"><Plus className="size-4" />{tt("Бір жауапты сұрақ")}</button>
            <button type="button" onClick={() => addQ("multi")} className="btn-outline"><Plus className="size-4" />{tt("Бірнеше жауапты")}</button>
            <button type="button" onClick={() => addQ("match")} className="btn-outline"><Plus className="size-4" />{tt("Сәйкестендіру")}</button>
          </div>
        </section>
      </fieldset>

      {canEdit && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/90 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-10">
            <button type="button" onClick={save} disabled={pending} className="btn-primary">{pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{tt("Сақтау")}</button>
            {dirty && <span className="text-xs text-amber-700">{tt("Сақталмаған өзгерістер бар")}</span>}
            {msg.ok && <span className="text-sm text-emerald-700">{msg.ok}</span>}
            {msg.err && <span className="text-sm text-red-600">{tt(msg.err)}</span>}
            {msg.list && msg.list.length > 0 && <details className="text-xs text-amber-800"><summary className="cursor-pointer">{tt("{n} ескерту", { n: msg.list.length })}</summary><ul className="mt-1 max-h-40 overflow-auto">{msg.list.map((x) => <li key={x}>{x}</li>)}</ul></details>}
            {d.id && <button type="button" onClick={remove} disabled={pending} className="btn-ghost ml-auto text-red-600"><Trash2 className="size-4" />{tt("Тестті жою")}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
