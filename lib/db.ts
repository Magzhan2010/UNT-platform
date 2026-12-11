// Data layer. Google Sheets is the source of truth when configured;
// otherwise seed JSON (data/seed) is read and writes go to .data/*.json (local dev only).
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { appendRows, readTabs, sheetsEnabled } from "./sheets";
import type {
  Attempt, Context, ExamEvent, Question, QType, ResultRow, Section, ShowAnswers, Student, Test,
} from "./types";

const STATIC_TABS = ["Questions", "Contexts", "Tests", "Students"] as const;
const LIVE_TABS = ["Results", "Attempts", "Events"] as const;
type Tab = (typeof STATIC_TABS)[number] | (typeof LIVE_TABS)[number];

const TTL = Number(process.env.SHEETS_CACHE_SECONDS ?? 60) * 1000;
const cache = new Map<string, { at: number; rows: string[][] }>();

// Vercel's filesystem is read-only except /tmp (ephemeral — connect Google Sheets for real use)
const LOCAL_DIR = process.env.VERCEL ? "/tmp/dls-data" : path.join(process.cwd(), ".data");
const SEED_DIR = path.join(process.cwd(), "data", "seed");

async function readLocal(tab: Tab): Promise<string[][]> {
  for (const dir of [LOCAL_DIR, SEED_DIR]) {
    try {
      return JSON.parse(await fs.readFile(path.join(dir, `${tab}.json`), "utf8")) as string[][];
    } catch { /* try next */ }
  }
  return [];
}

async function rows(tab: Tab, fresh = false): Promise<string[][]> {
  const hit = cache.get(tab);
  const ttl = (LIVE_TABS as readonly string[]).includes(tab) ? 3000 : TTL;
  if (!fresh && hit && Date.now() - hit.at < ttl) return hit.rows;
  let data: string[][];
  if (sheetsEnabled()) {
    data = (await readTabs([tab]))[tab];
  } else {
    data = await readLocal(tab);
  }
  cache.set(tab, { at: Date.now(), rows: data });
  return data;
}

async function append(tab: Tab, header: string[], values: (string | number)[][]): Promise<void> {
  cache.delete(tab);
  if (sheetsEnabled()) return appendRows(tab, values);
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  const existing = await readLocal(tab);
  const base = existing.length ? existing : [header];
  base.push(...values.map((r) => r.map(String)));
  await fs.writeFile(path.join(LOCAL_DIR, `${tab}.json`), JSON.stringify(base));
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
  // 20.12.2026 9:00[:00]  (Google Sheets ru/kz locale)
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
const safeJson = <T,>(v: string, fallback: T): T => {
  try { return JSON.parse(v) as T; } catch { return fallback; }
};

/* ---------------- static content ---------------- */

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
  }));
}

export async function getTest(id: string): Promise<Test | undefined> {
  return (await getTests()).find((t) => t.id === id);
}

export async function getStudents(): Promise<Student[]> {
  return objects(await rows("Students")).map((r) => ({
    id: r.id,
    fullName: r.full_name,
    className: r.class,
    login: r.login.trim().toLowerCase(),
    password: r.password,
    role: r.role === "teacher" ? "teacher" : "student",
    profileSubjects: r.profile_subjects ? r.profile_subjects.split(",").map((s) => s.trim()) : [],
    targetScore: r.target_score ? Number(r.target_score) : null,
  }));
}

export async function getStudent(id: string): Promise<Student | undefined> {
  return (await getStudents()).find((s) => s.id === id);
}

/* ---------------- live data ---------------- */

const RESULT_HEADER = ["submitted_at", "attempt_id", "student_id", "student_name", "class", "test_id", "test_title",
  "score", "max_score", "percent", "section_scores", "duration_sec", "violations", "status", "answers"];
const ATTEMPT_HEADER = ["started_at", "attempt_id", "student_id", "test_id", "deadline", "seed"];
const EVENT_HEADER = ["ts", "attempt_id", "student_id", "type", "detail"];

export async function getResults(fresh = false): Promise<ResultRow[]> {
  const seen = new Set<string>();
  return objects(await rows("Results", fresh)).filter((r) => {
    // the same attempt can never count twice (e.g. two tabs submitting at once)
    if (seen.has(r.attempt_id)) return false;
    seen.add(r.attempt_id);
    return true;
  }).map((r) => ({
    submittedAt: date(r.submitted_at) ?? new Date(0),
    attemptId: r.attempt_id,
    studentId: r.student_id,
    studentName: r.student_name,
    className: r.class,
    testId: r.test_id,
    testTitle: r.test_title,
    score: Number(r.score),
    maxScore: Number(r.max_score),
    percent: Number(r.percent),
    sections: safeJson(r.section_scores, []),
    durationSec: Number(r.duration_sec),
    violations: Number(r.violations),
    status: (r.status || "submitted") as ResultRow["status"],
    answers: safeJson(r.answers, {}),
  }));
}

export async function saveResult(r: ResultRow): Promise<void> {
  await append("Results", RESULT_HEADER, [[
    r.submittedAt.toISOString(), r.attemptId, r.studentId, r.studentName, r.className, r.testId, r.testTitle,
    r.score, r.maxScore, r.percent, JSON.stringify(r.sections), r.durationSec, r.violations, r.status,
    JSON.stringify(r.answers),
  ]]);
}

export async function getAttempts(fresh = false): Promise<Attempt[]> {
  return objects(await rows("Attempts", fresh)).map((r) => ({
    startedAt: date(r.started_at) ?? new Date(0),
    attemptId: r.attempt_id,
    studentId: r.student_id,
    testId: r.test_id,
    deadline: date(r.deadline) ?? new Date(0),
    seed: Number(r.seed),
  }));
}

export async function saveAttempt(a: Attempt): Promise<void> {
  await append("Attempts", ATTEMPT_HEADER, [[
    a.startedAt.toISOString(), a.attemptId, a.studentId, a.testId, a.deadline.toISOString(), a.seed,
  ]]);
}

export async function getEvents(attemptId?: string): Promise<ExamEvent[]> {
  const list = objects(await rows("Events", true)).map((r) => ({
    ts: r.ts, attemptId: r.attempt_id, studentId: r.student_id, type: r.type, detail: r.detail,
  }));
  return attemptId ? list.filter((e) => e.attemptId === attemptId) : list;
}

export async function saveEvents(events: ExamEvent[]): Promise<void> {
  await append("Events", EVENT_HEADER, events.map((e) => [e.ts, e.attemptId, e.studentId, e.type, e.detail]));
}

export function storageMode(): "google-sheets" | "local" {
  return sheetsEnabled() ? "google-sheets" : "local";
}
