import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { saveEvents } from "@/lib/db";
import type { AttemptToken } from "@/lib/exam-types";
import { verifyPayload } from "@/lib/session-token";

export const runtime = "nodejs";

interface Body { token: string; events: { ts: string; type: string; detail?: string }[] }

export async function POST(req: Request) {
  // sendBeacon posts text/plain, fetch posts JSON — accept both
  let body: Body;
  try { body = JSON.parse(await req.text()) as Body; } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const [session, tok] = await Promise.all([getSession(), verifyPayload<AttemptToken>(body.token)]);
  if (!session || !tok || tok.sid !== session.sid) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const recv = new Date().toISOString();
  const events = (body.events ?? []).slice(0, 300).map((e) => ({
    ts: recv, // server receive time — the client clock is never trusted
    attemptId: tok.aid,
    studentId: tok.sid,
    type: String(e.type).slice(0, 40),
    detail: String(e.detail ?? "").slice(0, 2000),
  }));
  await saveEvents(events);
  return NextResponse.json({ ok: true, saved: events.length });
}
