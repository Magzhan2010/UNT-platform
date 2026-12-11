import { NextResponse } from "next/server";
import { storageMode } from "@/lib/db";
import { dssEnabled, dssGrade11 } from "@/lib/dss";
import { kv } from "@/lib/kv";

let lastKvCheck: { at: number; result: string } | null = null;

// write+read one fixed key, at most once a minute per instance
async function kvCheck(): Promise<string> {
  if (lastKvCheck && Date.now() - lastKvCheck.at < 60_000) return lastKvCheck.result;
  const stamp = new Date().toISOString();
  let result: string;
  try {
    await kv().set("health:ping", JSON.stringify(stamp));
    result = (await kv().get("health:ping")) === JSON.stringify(stamp) ? "ok" : "mismatch";
  } catch (e) {
    result = `error: ${(e as Error).message}`.slice(0, 200);
  }
  lastKvCheck = { at: Date.now(), result };
  return result;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Counts only — no personal data.
export async function GET(req: Request) {
  const kvStatus = new URL(req.url).searchParams.has("kv") ? await kvCheck() : undefined;
  let grade11: number | string = "disabled";
  if (dssEnabled()) {
    try {
      const list = await dssGrade11();
      grade11 = list.length;
      const withEmail = list.filter((s) => s.email).length;
      return NextResponse.json({ ok: true, storage: storageMode(), kv: kvStatus, dss: { grade11, withEmail } });
    } catch (e) {
      grade11 = `error: ${(e as Error).message}`;
    }
  }
  return NextResponse.json({ ok: true, storage: storageMode(), kv: kvStatus, dss: { grade11 } });
}
