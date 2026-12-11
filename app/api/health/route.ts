import { NextResponse } from "next/server";
import { storageMode } from "@/lib/db";
import { dssEnabled, dssGrade11 } from "@/lib/dss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Counts only — no personal data.
export async function GET() {
  let grade11: number | string = "disabled";
  if (dssEnabled()) {
    try {
      const list = await dssGrade11();
      grade11 = list.length;
      const withEmail = list.filter((s) => s.email).length;
      return NextResponse.json({ ok: true, storage: storageMode(), dss: { grade11, withEmail } });
    } catch (e) {
      grade11 = `error: ${(e as Error).message}`;
    }
  }
  return NextResponse.json({ ok: true, storage: storageMode(), dss: { grade11 } });
}
