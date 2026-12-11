import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Layers, Lock, ShieldCheck } from "lucide-react";
import { ExamLoader } from "@/components/exam/ExamLoader";
import { requireSession } from "@/lib/auth";
import { getQuestions, getTest } from "@/lib/db";
import { availability, buildPayload, sectionQuestions } from "@/lib/exam";
import { subjectName } from "@/lib/subjects";
import { startAttempt } from "./actions";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Тест" };
export const dynamic = "force-dynamic";

export default async function ExamPage({ params }: { params: Promise<{ testId: string }> }) {
  const tt = await getT();
  const { testId } = await params;
  const s = await requireSession();
  const test = await getTest(decodeURIComponent(testId));
  if (!test) notFound();
  const av = await availability(test, s);

  if (av.ok && av.resume) {
    const payload = await buildPayload(test, av.resume, s);
    return <ExamLoader payload={payload} />;
  }

  const all = await getQuestions();
  const counts = test.sections.map((sec) => ({ ...sec, n: sectionQuestions(all, sec.subject, sec.variant, test.lang).length }));
  const start = startAttempt.bind(null, test.id);

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4">
      <div className="card w-full max-w-lg p-7 animate-fade-up sm:p-9">
        <Link href="/tests" className="btn-ghost -ml-3 h-8 px-3 text-xs"><ArrowLeft className="size-3.5" />{tt(" Тесттерге")}</Link>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-navy">{tt(test.title)}</h1>
        <ul className="mt-5 divide-y divide-line rounded-2xl border border-line">
          {counts.map((c) => (
            <li key={c.subject} className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="flex items-center gap-2 font-medium"><Layers className="size-4 text-brand" /> {tt(subjectName(c.subject))}</span>
              <span className="text-ink-faint">{c.variant}{tt("-нұсқа · ")}{c.n}{tt(" сұрақ")}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-soft"><Clock className="size-4" />{tt(" Уақыты: ")}<b className="text-ink">{test.durationMin}{tt(" минут")}</b>{tt(" · әрекет: ")}{av.attemptsUsed}/{test.attemptsAllowed}</p>
        <p className="mt-2 flex items-start gap-2 text-sm text-ink-soft"><ShieldCheck className="mt-0.5 size-4 shrink-0" />{tt(" «Бастау» басылғаннан кейін уақыт есептеле бастайды. Тест толық экранда өтеді, әр қадам тіркеледі.")}</p>
        {av.ok ? (
          <form action={start} className="mt-7">
            <button className="btn-primary h-12 w-full text-[15px]">{tt("Бастау")}</button>
          </form>
        ) : (
          <p className="mt-7 flex h-12 items-center justify-center gap-2 rounded-xl bg-canvas text-sm text-ink-soft"><Lock className="size-4" /> {tt(av.reason, av.reasonVars)}</p>
        )}
      </div>
    </main>
  );
}
