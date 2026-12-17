import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TestEditor } from "@/components/teacher/TestEditor";
import { requireSession } from "@/lib/auth";
import { getCustomTest } from "@/lib/content";
import { getStudent } from "@/lib/db";
import { SUBJECTS } from "@/lib/subjects";

export const metadata: Metadata = { title: "Тест редакторы" };
export const dynamic = "force-dynamic";

export default async function EditTest({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession("teacher");
  const { id } = await params;
  const me = await getStudent(s.sid);
  if (id === "new") {
    const subject = me?.profileSubjects.find((x) => SUBJECTS[x]) ?? "chemistry";
    return <TestEditor canEdit initial={{ title: "", subject, lang: "kk", durationMin: 40, showAnswers: "after_close", attemptsAllowed: 1, shuffleOptions: true, active: false, openFrom: "", closeAt: "", questions: [] }} />;
  }
  const t = await getCustomTest(id);
  if (!t || t.deleted) notFound();
  return (
    <TestEditor canEdit={t.createdBy === s.sid || Boolean(s.admin)} author={t.createdByName} initial={{
      id: t.id, title: t.title, subject: t.subject, lang: t.lang, durationMin: t.durationMin, showAnswers: t.showAnswers,
      attemptsAllowed: t.attemptsAllowed, shuffleOptions: t.shuffleOptions, active: t.active, openFrom: t.openFrom ?? "", closeAt: t.closeAt ?? "",
      questions: t.questions,
    }} />
  );
}
