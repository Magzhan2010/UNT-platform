// Data layer.
// Content (Questions, Contexts, Tests, teacher accounts) — Google Sheets when configured, otherwise data/seed.
// Students — DLS Student API (11th grade) + teacher rows from the Students tab.
// Live data (attempts, results, answer snapshots, profiles) — lib/kv.ts (Redis / Vercel Blob / local).
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Direction } from "./directions";
import { dssGrade11 } from "./dss";
import { kv, kvGetJson, kvSetJson } from "./kv";
import { readTabs, sheetsEnabled } from "./sheets";
import type { Attempt, Context, Question, QType, ResultRow, Section, ShowAnswers, Snapshot, Student, Test } from "./types";

type Tab = "Questions" | "Contexts" | "Tests" | "Students";

const TTL = Number(process.env.SHEETS_CACHE_SECONDS ?? 60) * 1000;
const cache = new Map<string, { at: number; rows: string[][] }>();
const SEED_DIR = path.join(process.cwd(), "data", "seed");

async function rows(tab: Tab): Promise<string[][]> {
  const hit = cache.get(tab);
  if (hit && Date.now() - hit.at < TTL) return hit.rows;
  let data: string[][];
  if (sheetsEnabled()) {
    data = (await readTabs([tab]))[tab];
  } else {
    try {
      data = JSON.parse(await fs.readFile(path.join(SEED_DIR, `${tab}.json`), "utf8")) as string[][];
    } catch {
      data = [];
    }
  }
  cache.set(tab, { at: Date.now(), rows: data });
  return data;
}

function objects(data: string[][]): Record<string, string>[] {
  if (data.length === 0) return [];
  const [header, ...body] = data;
  return body
    .filter((r) => r.some((c) => c !== "" && c != null))
    .map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").toString()])));
}

const truthy = (v: string) => /^(true|1|yes|иә|да)$/i.test(v.trim());
// Teachers type dates in school time (Qyzylorda, UTC+5); the server runs in UTC.
const TZ = process.env.SCHOOL_TZ_OFFSET ?? "+05:00";
const date = (v: string) => {
  let s = v.trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const [, d, mo, y, h = "0", mi = "0", se = "0"] = m;
    s = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${mi}:${se.padStart(2, "0")}`;
  } else {
    s = s.replace(" ", "T");
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += "T00:00:00";
  }
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) s += TZ;
  const out = new Date(s);
  return Number.isNaN(out.getTime()) ? null : out;
};

/* ---------------- content ---------------- */

export async function getQuestions(): Promise<Question[]> {
  return objects(await rows("Questions")).map((r) => ({
    id: r.id || `${r.subject}-v${r.variant}-q${r.num}`,
    subject: r.subject,
    variant: Number(r.variant),
    num: Number(r.num),
    type: (["single", "multi", "match"].includes(r.type) ? r.type : "single") as QType,
    contextId: r.context_id,
    text: r.question,
    options: Object.fromEntries(["A", "B", "C", "D", "E", "F"].filter((l) => r[l]?.trim()).map((l) => [l, r[l]])),
    items: [r.item_1, r.item_2].filter((x) => x && x.trim()),
    answer: (r.answer || "").replace(/\s+/g, "").toUpperCase(),
    image: r.image_url,
    lang: r.lang === "ru" ? "ru" : "kk",
  }));
}

export async function getContexts(): Promise<Map<string, Context>> {
  const list = objects(await rows("Contexts")).map((r) => ({
    id: r.id, subject: r.subject, variant: Number(r.variant), title: r.title, text: r.text,
  }));
  return new Map(list.map((c) => [c.id, c]));
}

export function parseSections(s: string): Section[] {
  return s.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
    const [subject, variant] = p.split(":");
    return { subject: subject.trim(), variant: Number(variant) };
  });
}

export async function getTests(): Promise<Test[]> {
  return objects(await rows("Tests")).map((r) => ({
    id: r.test_id,
    title: r.title,
    kind: r.kind === "ent" ? "ent" : "practice",
    sections: parseSections(r.sections),
    durationMin: Number(r.duration_min) || 80,
    active: truthy(r.active),
    shuffleOptions: truthy(r.shuffle_options),
    showAnswers: (["immediately", "after_close", "never"].includes(r.show_answers) ? r.show_answers : "never") as ShowAnswers,
    maxViolations: Number(r.max_violations) || 3,
    attemptsAllowed: Number(r.attempts_allowed) || 1,
    classes: r.classes ? r.classes.split(",").map((c) => c.trim()).filter(Boolean) : [],
    openFrom: date(r.open_from),
    closeAt: date(r.close_at),
    lang: r.lang === "ru" ? "ru" : "kk",
  }));
}

export async function getTest(id: string): Promise<Test | undefined> {
  return (await getTests()).find((t) => t.id === id);
}

/* ---------------- people ---------------- */

async function sheetPeople(): Promise<Student[]> {
  return objects(await rows("Students")).map((r) => ({
    id: r.id,
    fullName: r.full_name,
    className: r.class,
    login: r.login.trim().toLowerCase(),
    email: "",
    password: r.password,
    role: r.role === "teacher" ? "teacher" : "student",
    profileSubjects: r.profile_subjects ? r.profile_subjects.split(",").map((s) => s.trim()) : [],
    targetScore: r.target_score ? Number(r.target_score) : null,
    photoUrl: null,
    mentor: "",
    source: "sheet",
  }));
}

/** Teachers from the Students tab + every 11th grader from the DLS API. */
export async function getStudents(): Promise<Student[]> {
  const [sheet, dss, directions] = await Promise.all([
    sheetPeople(),
    dssGrade11().catch((e) => { console.error("DLS API:", e); return []; }),
    getAllDirections(),
  ]);
  const fromDss: Student[] = dss.map((d) => {
    const dir = directions.get(d.id);
    const pair = dir?.pair ? dir.pair.split("-") : [];
    return {
      id: d.id,
      fullName: d.name,
      className: String(d.class),
      login: (d.email || d.id).trim().toLowerCase(),
      email: d.email ?? "",
      password: "",
      role: "student",
      profileSubjects: pair,
      targetScore: dir?.targetScore ?? null,
      photoUrl: d.photoUrl ?? null,
      mentor: d.mentor ?? "",
      source: "dss",
    };
  });
  const ids = new Set(fromDss.map((s) => s.id));
  return [...fromDss, ...sheet.filter((s) => !ids.has(s.id))];
}

export async function getStudent(id: string): Promise<Student | undefined> {
  return (await getStudents()).find((s) => s.id === id);
}

/* ---------------- live data (kv) ---------------- */

const revive = (r: ResultRow): ResultRow => ({ ...r, submittedAt: new Date(r.submittedAt) });
const reviveA = (a: Attempt): Attempt => ({ ...a, startedAt: new Date(a.startedAt), deadline: new Date(a.deadline) });

const liveCache = new Map<string, { at: number; v: unknown }>();
async function cached<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const hit = liveCache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.v as T;
  const v = await fn();
  liveCache.set(key, { at: Date.now(), v });
  return v;
}

export async function getResultsOf(studentId: string): Promise<ResultRow[]> {
  return ((await kvGetJson<ResultRow[]>(`results:${studentId}`)) ?? []).map(revive);
}

/** Every result of every student (teacher views). */
export async function getResults(): Promise<ResultRow[]> {
  return cached("all-results", 5000, async () => {
    const keys = await kv().keys("results");
    const lists = await Promise.all(keys.map((k) => kvGetJson<ResultRow[]>(k)));
    return lists.flatMap((l) => l ?? []).map(revive);
  });
}

export async function saveResult(r: ResultRow): Promise<boolean> {
  const list = await getResultsOf(r.studentId);
  if (list.some((x) => x.attemptId === r.attemptId)) return false; // never count an attempt twice
  list.push(r);
  await kvSetJson(`results:${r.studentId}`, list);
  liveCache.delete("all-results");
  return true;
}

export async function getAttemptsOf(studentId: string): Promise<Attempt[]> {
  return ((await kvGetJson<Attempt[]>(`attempts:${studentId}`)) ?? []).map(reviveA);
}

export async function getAllAttempts(): Promise<Attempt[]> {
  const keys = await kv().keys("attempts");
  const lists = await Promise.all(keys.map((k) => kvGetJson<Attempt[]>(k)));
  return lists.flatMap((l) => l ?? []).map(reviveA);
}

export async function saveAttempt(a: Attempt): Promise<void> {
  const list = await getAttemptsOf(a.studentId);
  list.push(a);
  await kvSetJson(`attempts:${a.studentId}`, list);
}

export async function getSnapshot(attemptId: string): Promise<Snapshot | null> {
  return kvGetJson<Snapshot>(`snap:${attemptId}`);
}

export async function saveSnapshot(attemptId: string, s: Snapshot): Promise<void> {
  await kvSetJson(`snap:${attemptId}`, s);
}

export async function getDirection(studentId: string): Promise<Direction | null> {
  return kvGetJson<Direction>(`direction:${studentId}`);
}

export async function saveDirection(studentId: string, d: Direction): Promise<void> {
  await kvSetJson(`direction:${studentId}`, d);
  liveCache.delete("directions");
}

export async function getAllDirections(): Promise<Map<string, Direction>> {
  return cached("directions", 15000, async () => {
    const keys = await kv().keys("direction");
    const vals = await Promise.all(keys.map(async (k) => [k.slice("direction:".length), await kvGetJson<Direction>(k)] as const));
    return new Map(vals.filter((v): v is readonly [string, Direction] => v[1] != null));
  });
}

export function storageMode(): string {
  const live = kv().name === "redis" ? "Upstash Redis" : kv().name === "blob" ? "Vercel Blob" : "локалды файлдар";
  return `${sheetsEnabled() ? "Google Sheets" : "seed"} + ${live}`;
}
