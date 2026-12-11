// Read-only client for the DLS Student Data API (https://dls.edu.kz/api/v1).
// Server-only: the key must never reach the browser.
import "server-only";

const BASE = (process.env.DLS_API_URL || "https://dls.edu.kz/api/v1").replace(/\/$/, "");
const LIST_FIELDS = "id,name,class,mentor,email,englishLevel,photoUrl,overallScore,overall,status";
const DETAIL_FIELDS =
  "id,name,class,mentor,email,englishLevel,arrivalDate,status,photoUrl,overallScore,overall,academic,reading,sport,leadership,careerDev,behaviorBreakdown,psychometry";

export interface DssStudent {
  id: string;
  name: string;
  class: number;
  mentor?: string;
  email?: string;
  englishLevel?: string;
  arrivalDate?: string;
  status?: string;
  photoUrl?: string | null;
  overallScore?: number;
  overall?: Record<string, number>;
  academic?: { quarters?: Record<string, Record<string, unknown>>; average?: number; participation?: unknown };
  reading?: Record<string, unknown>;
  sport?: Record<string, unknown>;
  leadership?: Record<string, unknown>;
  careerDev?: Record<string, unknown>;
  behaviorBreakdown?: Record<string, unknown>;
  psychometry?: { mbti?: string; mbtiTitle?: string; intelligences?: unknown; gallup?: unknown };
}

export function dssEnabled(): boolean {
  return Boolean(process.env.DLS_API_KEY);
}

const cache = new Map<string, { at: number; etag?: string; data: unknown }>();
const TTL = 60_000;

async function call<T>(path: string): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  const headers: Record<string, string> = { "X-API-Key": process.env.DLS_API_KEY ?? "" };
  if (hit?.etag) headers["If-None-Match"] = hit.etag;
  const res = await fetch(BASE + path, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (res.status === 304 && hit) {
    hit.at = Date.now();
    return hit.data as T;
  }
  if (!res.ok) {
    if (hit) return hit.data as T; // serve stale data if the school API is briefly down
    throw new Error(`DLS API ${res.status}`);
  }
  const json = (await res.json()) as { data: T };
  cache.set(path, { at: Date.now(), etag: res.headers.get("etag") ?? undefined, data: json.data });
  return json.data;
}

/** All 11th graders (the ENT cohort). */
export async function dssGrade11(): Promise<DssStudent[]> {
  if (!dssEnabled()) return [];
  const list = await call<DssStudent[]>(`/students?class=11&fields=${LIST_FIELDS}`);
  return list.map((s) => ({ ...s, id: String(s.id) }));
}

export async function dssStudent(id: string): Promise<DssStudent | null> {
  if (!dssEnabled()) return null;
  try {
    const s = await call<DssStudent>(`/students/${encodeURIComponent(id)}?fields=${DETAIL_FIELDS}`);
    return { ...s, id: String(s.id) };
  } catch {
    return null;
  }
}

export const OVERALL_LABELS: Record<string, string> = {
  academ: "Академия", sport: "Спорт", behavior: "Тәртіп", leadership: "Көшбасшылық", careerDev: "Карьера", reading: "Оқу",
};
