// Pictures uploaded by teachers for their questions. The Blob store is private, so pictures are
// streamed through here and only signed-in users (middleware) can see them.
import { NextResponse } from "next/server";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const m = name.match(/^[a-z0-9-]+\.(png|jpe?g|webp|gif)$/i);
  if (!m || !process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { get } = await import("@vercel/blob");
  try {
    const r = await get(`media/${name}`, { access: "private" });
    if (!r || r.statusCode !== 200 || !r.stream) return NextResponse.json({ error: "not found" }, { status: 404 });
    return new Response(r.stream, {
      headers: { "Content-Type": TYPES[m[1].toLowerCase()], "Cache-Control": "private, max-age=604800, immutable" },
    });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
