"use client";
import dynamic from "next/dynamic";
import type { ExamPayload } from "@/lib/exam-types";

// Client-only: the exam restores state from localStorage and relies on browser APIs.
const ExamClient = dynamic(() => import("./ExamClient").then((m) => m.ExamClient), {
  ssr: false,
  loading: () => <div className="grid min-h-dvh place-items-center text-sm text-ink-faint">Тест жүктелуде…</div>,
});

export function ExamLoader({ payload }: { payload: ExamPayload }) {
  return <ExamClient payload={payload} />;
}
