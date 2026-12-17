import Link from "next/link";
import type { Metadata } from "next";
import { FilePlus2, Pencil, Users } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getCustomTests } from "@/lib/content";
import { getResults } from "@/lib/db";
import { problemsOf } from "@/lib/qcheck";
import { subjectName } from "@/lib/subjects";
import { getLang, getT } from "@/lib/i18n-server";
import { fmtDate } from "@/lib/stats";

export const metadata: Metadata = { title: "Менің тесттерім" };
export const dynamic = "force-dynamic";

export default async function MyTests({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const tt = await getT();
  const lang = await getLang();
  const s = await requireSession("teacher");
  const sp = await searchParams;
  const [tests, results] = await Promise.all([getCustomTests(), getResults()]);
  const showAll = sp.all === "1";
  const list = showAll ? tests : tests.filter((t) => t.createdBy === s.sid);

  return (
    <>
      <PageHeader eyebrow={tt("Мұғалім")} title={tt("Менің тесттерім")}
        desc={tt("Өз тестіңізді сайттың өзінде құрыңыз: сұрақтар, суреттер, дұрыс жауаптар. Сақтағаннан кейін тест оқушыларға «Тесттер» бөлімінде шығады.")}
        action={<Link href="/teacher/my-tests/new" className="btn-primary"><FilePlus2 className="size-4" />{tt("Жаңа тест")}</Link>} />

      <div className="mb-4 flex gap-2">
        <Link href="/teacher/my-tests" className={`chip h-8 border px-3 text-[13px] ${!showAll ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft"}`}>{tt("Менікі")}</Link>
        <Link href="/teacher/my-tests?all=1" className={`chip h-8 border px-3 text-[13px] ${showAll ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink-soft"}`}>{tt("Барлық мұғалімдердікі")} · {tests.length}</Link>
      </div>

      {list.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((t) => {
            const taken = new Set(results.filter((r) => r.testId === t.id).map((r) => r.studentId)).size;
            const bad = t.questions.filter((q) => problemsOf(q).length).length;
            const status = !t.questions.length ? ["Бос", "bg-slate-100 text-slate-600"] : bad ? ["Қателері бар", "bg-amber-50 text-amber-800"] : t.active ? ["Ашық", "bg-emerald-50 text-emerald-700"] : ["Жоба", "bg-slate-100 text-slate-600"];
            const mine = t.createdBy === s.sid || s.admin;
            return (
              <div key={t.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink-faint">{tt(subjectName(t.subject))} · {t.lang === "ru" ? "RU" : "ҚАЗ"} · {t.durationMin} {tt("мин")}</p>
                    <h3 className="mt-1 font-semibold text-navy">{t.title}</h3>
                  </div>
                  <span className={`chip shrink-0 ${status[1]}`}>{tt(status[0])}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-4 text-sm text-ink-soft">
                  <span>{t.questions.length} {tt("сұрақ")}</span>
                  <span className="flex items-center gap-1"><Users className="size-3.5" />{taken} {tt("оқушы тапсырды")}</span>
                  <span>{t.createdByName}</span>
                </div>
                <p className="mt-1 text-xs text-ink-faint">{tt("Жаңартылды")}: {fmtDate(new Date(t.updatedAt), true, lang)}</p>
                <div className="mt-4 flex gap-2 border-t border-line pt-4">
                  {mine ? <Link href={`/teacher/my-tests/${t.id}`} className="btn-outline h-9"><Pencil className="size-4" />{tt("Өңдеу")}</Link> : <Link href={`/teacher/my-tests/${t.id}`} className="btn-ghost h-9">{tt("Қарау")}</Link>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card"><EmptyState icon={FilePlus2} title={tt("Әзірге тест жоқ")} desc={tt("Бірінші тестіңізді құрыңыз немесе Excel/Google Sheets-тен сұрақтарды қойыңыз.")} href="/teacher/my-tests/new" cta={tt("Жаңа тест")} /></div>
      )}
    </>
  );
}
