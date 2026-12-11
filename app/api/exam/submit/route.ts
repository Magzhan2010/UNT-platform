import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getEvents, getResults, getTest } from "@/lib/db";
import { finalize, GRACE_MS, replayEvents } from "@/lib/exam";
import type { AttemptToken } from "@/lib/exam-types";
import { verifyPayload } from "@/lib/session-token";
import type { Answers } from "@/lib/types";

export const runtime = "nodejs";

interface Body { token: string; answers: Answers; violations: number; reason: "manual" | "violations" | "timeout" }

export async function POST(req: Request) {
  let body: Body;
  try { body = JSON.parse(await req.text()) as Body; } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const [session, tok] = await Promise.all([getSession(), verifyPayload<AttemptToken>(body.token)]);
  if (!session || !tok || tok.sid !== session.sid) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const existing = (await getResults(true)).find((r) => r.attemptId === tok.aid);
  if (existing) return NextResponse.json({ ok: true, attemptId: tok.aid, already: true });

  const test = await getTest(tok.tid);
  if (!test) return NextResponse.json({ error: "test not found" }, { status: 404 });

  const now = Date.now();
  const events = await getEvents(tok.aid);
  const log = replayEvents(events);
  let answers: Answers = body.answers ?? {};
  let status: "submitted" | "auto_submitted" | "timeout" =
    body.reason === "violations" ? "auto_submitted" : body.reason === "timeout" ? "timeout" : "submitted";

  if (now > tok.dl + GRACE_MS) {
    // Late submission: trust only what was logged before the deadline.
    answers = replayEvents(events.filter((e) => new Date(e.ts).getTime() <= tok.dl + GRACE_MS)).answers;
    status = "timeout";
  }
  const violations = Math.max(Number(body.violations) || 0, log.violations);

  const row = await finalize({
    test, attemptId: tok.aid, studentId: tok.sid, startedAt: tok.st, answers, violations, status,
    submittedAt: new Date(Math.min(now, tok.dl + GRACE_MS)),
  });
  return NextResponse.json({ ok: true, attemptId: row.attemptId });
}
