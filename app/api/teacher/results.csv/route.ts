import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getResults } from "@/lib/db";
import { subjectName } from "@/lib/subjects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const rows = (await getResults()).sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
  const lines = [["Күні", "Оқушы", "Сынып", "Тест", "Балл", "Макс", "%", "Пәндер", "Ұзақтығы (мин)", "Бұзушылық", "Статус"].map(cell).join(",")];
  for (const r of rows) {
    lines.push([
      r.submittedAt.toISOString().replace("T", " ").slice(0, 16), r.studentName, r.className, r.testTitle, r.score, r.maxScore, r.percent,
      r.sections.map((x) => `${subjectName(x.subject)} ${x.score}/${x.max}`).join("; "), Math.round(r.durationSec / 60), r.violations, r.status,
    ].map(cell).join(","));
  }
  return new NextResponse("﻿" + lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="dls-ent-results.csv"', "Cache-Control": "no-store" },
  });
}
