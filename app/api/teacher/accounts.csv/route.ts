import { NextResponse } from "next/server";
import { changedSet, initialPassword } from "@/lib/accounts";
import { getSession } from "@/lib/auth";
import { getStudents } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const pupils = (await getStudents()).filter((p) => p.source === "dss").sort((a, b) => a.fullName.localeCompare(b.fullName));
  const changed = await changedSet(pupils.map((p) => p.id));
  const lines = [["Аты-жөні", "Сынып", "Логин", "Бастапқы құпиясөз"].map(cell).join(",")];
  for (const p of pupils) {
    lines.push([p.fullName, p.className, p.email || p.id, changed.has(p.id) ? "(оқушы өзгерткен)" : initialPassword(p.id)].map(cell).join(","));
  }
  return new NextResponse("﻿" + lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="dls-ent-accounts.csv"', "Cache-Control": "no-store" },
  });
}
