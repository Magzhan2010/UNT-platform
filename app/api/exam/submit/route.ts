import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getResultsOf, getSnapshot, getTest, saveSnapshot } from "@/lib/db";
import { finalize, GRACE_MS } from "@/lib/exam";
import type { AttemptToken } from "@/lib/exam-types";
import { verifyPayload } from "@/lib/session-token";
import type { Answers } from "@/lib/types";

export const runtime = "nodejs";

interface Body {
  token: string;
  answers: Answers;
  violations: number;
  reason: "manual" | "violations" | "timeout";
  log?: { ts: string; type: string; detail?: string }[];
}

export async function POST(req: Request) {
  let body: Body;
  try { body = JSON.parse(await req.text()) as Body; } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const [session, tok] = await Promise.all([getSession(), verifyPayload<AttemptToken>(body.token)]);
  if (!session || !tok || tok.sid !== session.sid) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  if ((await getResultsOf(tok.sid)).some((r) => r.attemptId === tok.aid)) {
    return NextResponse.json({ ok: true, attemptId: tok.aid, already: true });
  }
  const test = await getTest(tok.tid);
  if (!test) return NextResponse.json({ error: "test not found" }, { status: 404 });

  const now = Date.now();
  const snap = await getSnapshot(tok.aid);
  const late = now > tok.dl + GRACE_MS;
  // Late submission: only the last snapshot accepted before the deadline counts.
  const answers: Answers = late ? snap?.answers ?? {} : body.answers ?? {};
  const violations = Math.max(Number(body.violations) || 0, snap?.violations ?? 0);
  const status = late ? "timeout" : body.reason === "violations" ? "auto_submitted" : body.reason === "timeout" ? "timeout" : "submitted";

  if (!late && body.log) {
    await saveSnapshot(tok.aid, {
      answers, violations, receivedAt: new Date().toISOString(),
      log: body.log.slice(-1500).map((e) => ({ ts: String(e.ts).slice(0, 40), type: String(e.type).slice(0, 40), detail: String(e.detail ?? "").slice(0, 400) })),
    });
  }
  const row = await finalize({
    test, attemptId: tok.aid, studentId: tok.sid, startedAt: tok.st, answers, violations, status,
    submittedAt: new Date(Math.min(now, tok.dl + GRACE_MS)),
  });
  return NextResponse.json({ ok: true, attemptId: row.attemptId });
}
