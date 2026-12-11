import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { saveSnapshot } from "@/lib/db";
import { GRACE_MS } from "@/lib/exam";
import type { AttemptToken } from "@/lib/exam-types";
import { snapshotIntervalMs } from "@/lib/kv";
import { verifyPayload } from "@/lib/session-token";
import type { Answers } from "@/lib/types";

export const runtime = "nodejs";

interface Body {
  token: string;
  answers: Answers;
  violations: number;
  log: { ts: string; type: string; detail?: string }[];
}

// The exam page sends its whole state (answers + step log) every few seconds.
// Snapshots that arrive after the deadline are refused, so the last stored one is the state at the deadline.
export async function POST(req: Request) {
  let body: Body;
  try { body = JSON.parse(await req.text()) as Body; } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const [session, tok] = await Promise.all([getSession(), verifyPayload<AttemptToken>(body.token)]);
  if (!session || !tok || tok.sid !== session.sid) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (Date.now() > tok.dl + GRACE_MS) return NextResponse.json({ error: "time is over" }, { status: 409 });
  const log = (body.log ?? []).slice(-1500).map((e) => ({
    ts: String(e.ts).slice(0, 40), type: String(e.type).slice(0, 40), detail: String(e.detail ?? "").slice(0, 400),
  }));
  await saveSnapshot(tok.aid, {
    answers: body.answers ?? {},
    violations: Math.max(0, Number(body.violations) || 0),
    log,
    receivedAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true, interval: snapshotIntervalMs() });
}
