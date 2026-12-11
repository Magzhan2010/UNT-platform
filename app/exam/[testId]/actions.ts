"use server";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getTest, saveAttempt } from "@/lib/db";
import { availability, newAttempt } from "@/lib/exam";

export async function startAttempt(testId: string): Promise<void> {
  const s = await requireSession();
  const test = await getTest(testId);
  if (!test) redirect("/tests");
  const av = await availability(test, s);
  if (av.ok && !av.resume) await saveAttempt(newAttempt(test, s));
  redirect(`/exam/${encodeURIComponent(testId)}`);
}
