"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, KeyRound, Loader2, Power, ShieldCheck, Upload, UserPlus } from "lucide-react";
import { useT } from "@/components/Lang";
import { importTeachersAction, previewTeachersAction, resetTeacherPasswordAction, updateTeacherAction } from "@/app/(app)/teacher/actions";
import { SUBJECTS } from "@/lib/subjects";

export interface TeacherRow { id: string; fullName: string; email: string; subjects: string[]; admin: boolean; active: boolean; initialPw: boolean; lastLoginAt?: string; createdAt: string }
interface Cred { fullName: string; email: string; subjects: string[]; password: string }

const csvCell = (s: string) => (/[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
function downloadCsv(name: string, rows: string[][]) {
  const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const TEMPLATE = [["full_name", "email", "subjects", "admin"], ["Айгерім Сәрсенова", "a.sarsenova@dls.edu.kz", "Химия; Биология", ""], ["Иван Петров", "i.petrov@dls.edu.kz", "Математика", ""]];

export function TeamManager({ teachers, site }: { teachers: TeacherRow[]; site: string }) {
  const tt = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<{ rows: { fullName: string; email: string; subjects: string[]; admin: boolean }[]; errors: string[] } | null>(null);
  const [creds, setCreds] = useState<Cred[]>([]);
  const [info, setInfo] = useState<{ ok?: string; err?: string; list?: string[] }>({});
  const subj = (ids: string[]) => ids.map((x) => tt(SUBJECTS[x]?.name ?? x)).join(", ") || "—";

  const readFile = (f: File) => f.text().then((t) => { setText(t); setPreview(null); });
  const doPreview = () => start(async () => {
    setInfo({});
    const r = await previewTeachersAction(text);
    if (!r.ok) setInfo({ err: r.error }); else setPreview({ rows: r.rows, errors: r.errors });
  });
  const doImport = () => start(async () => {
    const r = await importTeachersAction(text);
    if (!r.ok) { setInfo({ err: r.error }); return; }
    setCreds((c) => [...r.created, ...c]);
    setInfo({ ok: tt("{n} аккаунт құрылды", { n: r.created.length }), list: [...r.skipped, ...r.errors] });
    setText(""); setPreview(null);
    router.refresh();
  });
  const reset = (id: string, name: string) => {
    if (!confirm(tt("{name} үшін жаңа құпиясөз жасаймыз ба? Ескісі жұмыс істемей қалады.", { name }))) return;
    start(async () => {
      const r = await resetTeacherPasswordAction(id);
      if (!r.ok) { setInfo({ err: r.error }); return; }
      setCreds((c) => [r.cred, ...c.filter((x) => x.email !== r.cred.email)]);
      router.refresh();
    });
  };
  const patch = (id: string, p: { active?: boolean; admin?: boolean }) => start(async () => {
    const r = await updateTeacherAction(id, p);
    if (!r.ok) setInfo({ err: r.error }); else router.refresh();
  });
  const exportCreds = () => downloadCsv(`DLS-teachers-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["full_name", "email", "password", "subjects", "site"], ...creds.map((c) => [c.fullName, c.email, c.password, subj(c.subjects), site]),
  ]);

  return (
    <div className="space-y-6">
      {creds.length > 0 && (
        <section className="card border-emerald-200 bg-emerald-50/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-emerald-900">{tt("Жаңа құпиясөздер")}</h2>
              <p className="mt-1 text-sm text-emerald-800">{tt("Құпиясөздер тек қазір көрінеді — CSV-ді жүктеп алып, мұғалімдерге жеке жіберіңіз. Бет жаңартылса, олар жоғалады.")}</p>
            </div>
            <button type="button" onClick={exportCreds} className="btn-primary"><Download className="size-4" />{tt("CSV жүктеу")}</button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-faint"><tr><th className="py-2 pr-3">{tt("Аты-жөні")}</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">{tt("Құпиясөз")}</th></tr></thead>
              <tbody className="divide-y divide-emerald-100">
                {creds.map((c) => <tr key={c.email}><td className="py-2 pr-3">{c.fullName}</td><td className="py-2 pr-3">{c.email}</td><td className="py-2 pr-3 font-mono font-semibold">{c.password}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold text-navy"><UserPlus className="size-4" />{tt("Мұғалімдерді қосу")}</h2>
          <button type="button" onClick={() => downloadCsv("DLS-teachers-template.csv", TEMPLATE)} className="btn-ghost h-9 text-xs"><Download className="size-3.5" />{tt("CSV үлгісі")}</button>
        </div>
        <p className="mt-2 text-sm text-ink-soft">{tt("CSV файлын жүктеңіз немесе Google Sheets / Excel-ден жолдарды көшіріп қойыңыз. Бағандар: full_name, email, subjects (пәндер «;» арқылы), admin (міндетті емес).")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="btn-outline cursor-pointer"><Upload className="size-4" />{tt("CSV таңдау")}
            <input type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ""; }} />
          </label>
        </div>
        <textarea value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} rows={6} className="input mt-3 h-auto py-2 font-mono text-[13px]"
          placeholder={"full_name\temail\tsubjects\nАйгерім Сәрсенова\ta.sarsenova@dls.edu.kz\tХимия; Биология"} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={doPreview} disabled={pending || !text.trim()} className="btn-outline">{tt("Алдын ала қарау")}</button>
          <button type="button" onClick={doImport} disabled={pending || !preview?.rows.length} className="btn-primary">{pending && <Loader2 className="size-4 animate-spin" />}{tt("Аккаунттарды құру")}{preview ? ` (${preview.rows.length})` : ""}</button>
          {info.ok && <span className="text-sm text-emerald-700">{info.ok}</span>}
          {info.err && <span className="text-sm text-red-600">{tt(info.err)}</span>}
        </div>
        {info.list && info.list.length > 0 && <ul className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{info.list.map((x) => <li key={x}>• {x}</li>)}</ul>}
        {preview && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-canvas text-left text-xs text-ink-faint"><tr><th className="px-3 py-2">{tt("Аты-жөні")}</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">{tt("Пәндер")}</th><th className="px-3 py-2">{tt("Әкімші")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {preview.rows.map((r) => <tr key={r.email}><td className="px-3 py-2">{r.fullName}</td><td className="px-3 py-2">{r.email}</td><td className="px-3 py-2">{subj(r.subjects)}</td><td className="px-3 py-2">{r.admin ? "✓" : ""}</td></tr>)}
              </tbody>
            </table>
            {preview.errors.length > 0 && <ul className="border-t border-line bg-amber-50 px-4 py-3 text-sm text-amber-800">{preview.errors.map((x) => <li key={x}>• {x}</li>)}</ul>}
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <h2 className="px-6 pt-6 font-semibold text-navy">{tt("Мұғалімдер")} <span className="text-ink-faint">· {teachers.length}</span></h2>
        {teachers.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-faint">
                <tr><th className="px-6 py-2 font-medium">{tt("Аты-жөні")}</th><th className="px-3 py-2 font-medium">Email</th><th className="px-3 py-2 font-medium">{tt("Пәндер")}</th><th className="px-3 py-2 font-medium">{tt("Күйі")}</th><th className="px-3 py-2 font-medium">{tt("Соңғы кіру")}</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {teachers.map((t) => (
                  <tr key={t.id} className={t.active ? "" : "opacity-50"}>
                    <td className="px-6 py-3 font-medium">{t.fullName}{t.admin && <span className="chip ml-2 bg-navy text-white"><ShieldCheck className="size-3" />{tt("Әкімші")}</span>}</td>
                    <td className="px-3 py-3 text-ink-soft">{t.email}</td>
                    <td className="px-3 py-3 text-ink-soft">{subj(t.subjects)}</td>
                    <td className="px-3 py-3">{!t.active ? <span className="chip bg-slate-100 text-slate-600">{tt("Өшірілген")}</span> : t.initialPw ? <span className="chip bg-amber-50 text-amber-700">{tt("Бастапқы құпиясөз")}</span> : <span className="chip bg-emerald-50 text-emerald-700">{tt("Өз құпиясөзі")}</span>}</td>
                    <td className="px-3 py-3 text-xs text-ink-faint">{t.lastLoginAt ? new Date(t.lastLoginAt).toLocaleString("ru-RU", { timeZone: "Asia/Qyzylorda", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" disabled={pending} onClick={() => reset(t.id, t.fullName)} className="btn-ghost h-8 px-2 text-xs" title={tt("Жаңа құпиясөз")}><KeyRound className="size-3.5" />{tt("Құпиясөз")}</button>
                        <button type="button" disabled={pending} onClick={() => patch(t.id, { admin: !t.admin })} className="btn-ghost h-8 px-2 text-xs"><ShieldCheck className="size-3.5" />{t.admin ? tt("Әкімшіліктен алу") : tt("Әкімші ету")}</button>
                        <button type="button" disabled={pending} onClick={() => patch(t.id, { active: !t.active })} className={`btn-ghost h-8 px-2 text-xs ${t.active ? "text-red-600" : "text-emerald-700"}`}><Power className="size-3.5" />{t.active ? tt("Өшіру") : tt("Қосу")}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="px-6 pb-6 pt-3 text-sm text-ink-soft">{tt("Әзірге мұғалім жоқ. Жоғарыдан CSV арқылы қосыңыз.")}</p>}
      </section>
    </div>
  );
}
